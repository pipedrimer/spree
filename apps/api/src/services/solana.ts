import crypto from 'node:crypto';
import bs58 from 'bs58';
import {
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  sendAndConfirmTransaction,
  SystemProgram,
  Transaction,
} from '@solana/web3.js';
import {
  createAssociatedTokenAccountIdempotentInstruction,
  createTransferInstruction,
  getAssociatedTokenAddressSync,
} from '@solana/spl-token';
import { SupportedAsset } from '@spree/shared';
import { AppConfig } from '../config.js';

export interface DevnetBalances {
  sol: number;
  usdc: number;
  usdt: number;
}

function deriveAesKey(secret: string): Buffer {
  return crypto.createHash('sha256').update(secret).digest();
}

/**
 * Generates a dedicated Solana deposit wallet for a user on signup.
 * Secret key is encrypted at rest (AES-256-GCM) so Spree can sweep incoming
 * deposits atomically into the liquidity vault + platform fee treasury wallet.
 */
export function generateUserSolanaDepositWallet(encryptionSecret: string): {
  publicKey: string;
  encryptedSecretKey: string;
} {
  const keypair = Keypair.generate();
  const key = deriveAesKey(encryptionSecret);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const rawSecret = Buffer.from(keypair.secretKey);
  const encrypted = Buffer.concat([cipher.update(rawSecret), cipher.final()]);
  const tag = cipher.getAuthTag();

  return {
    publicKey: keypair.publicKey.toBase58(),
    encryptedSecretKey: `${iv.toString('base64')}.${tag.toString('base64')}.${encrypted.toString('base64')}`,
  };
}

export function decryptUserDepositKeypair(
  encryptedSecretKey: string,
  encryptionSecret: string
): Keypair {
  const [ivB64, tagB64, dataB64] = encryptedSecretKey.split('.');
  const key = deriveAesKey(encryptionSecret);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivB64, 'base64'));
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataB64, 'base64')),
    decipher.final(),
  ]);
  return Keypair.fromSecretKey(new Uint8Array(decrypted));
}

export async function fetchDevnetWalletBalances(
  config: AppConfig,
  walletAddress: string
): Promise<DevnetBalances> {
  try {
    const conn = new Connection(config.solanaRpcUrl, 'confirmed');
    const owner = new PublicKey(walletAddress);
    const lamports = await conn.getBalance(owner);
    const sol = lamports / LAMPORTS_PER_SOL;

    const getSplBalance = async (mintStr: string): Promise<number> => {
      try {
        const mint = new PublicKey(mintStr);
        const ata = getAssociatedTokenAddressSync(mint, owner);
        const info = await conn.getTokenAccountBalance(ata);
        return Number(info.value.uiAmount ?? 0);
      } catch {
        return 0;
      }
    };

    const [usdc, usdt] = await Promise.all([
      getSplBalance(config.usdcMint),
      getSplBalance(config.usdtMint),
    ]);

    return { sol, usdc, usdt };
  } catch {
    return { sol: 0, usdc: 0, usdt: 0 };
  }
}

export function getSolanaExplorerUrl(
  network: 'devnet' | 'mainnet-beta',
  signature: string
): string {
  const cluster = network === 'devnet' ? '?cluster=devnet' : '';
  return `https://explorer.solana.com/tx/${signature}${cluster}`;
}

export function getSolanaAddressExplorerUrl(
  network: 'devnet' | 'mainnet-beta',
  address: string
): string {
  const cluster = network === 'devnet' ? '?cluster=devnet' : '';
  return `https://explorer.solana.com/address/${address}${cluster}`;
}

export function parseHotWalletKeypair(secret: string): Keypair | null {
  const clean = secret.trim();
  if (!clean) return null;
  try {
    if (clean.startsWith('[')) {
      return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(clean) as number[]));
    }
    return Keypair.fromSecretKey(bs58.decode(clean));
  } catch {
    return null;
  }
}

/**
 * Sweeps real crypto sent to the user's generated Solana deposit wallet in ONE atomic transaction:
 *   1) netCryptoAmount -> SPREE_FUNDING_VAULT_ADDRESS (NGN settlement liquidity vault)
 *   2) feeCryptoAmount -> SPREE_TREASURY_WALLET_ADDRESS (Spree platform fee revenue)
 * For SPL tokens (USDC/USDT), uses SPREE_HOT_WALLET_SECRET as feePayer when configured so
 * users sending pure USDC/USDT from exchanges don't need SOL in their generated deposit wallet.
 */
export async function sweepGeneratedWalletSplit(
  config: AppConfig,
  params: {
    encryptedSecretKey: string;
    asset: SupportedAsset;
    netCryptoAmount: number;
    feeCryptoAmount: number;
  }
): Promise<{ signature: string; explorerUrl: string }> {
  const conn = new Connection(config.solanaRpcUrl, 'confirmed');
  const depositKeypair = decryptUserDepositKeypair(
    params.encryptedSecretKey,
    config.walletEncryptionSecret
  );
  const hotWallet = parseHotWalletKeypair(config.hotWalletSecret);
  const vault = new PublicKey(config.fundingVaultAddress);
  const treasury = new PublicKey(config.treasuryWalletAddress);

  const tx = new Transaction();
  const signers: Keypair[] = [depositKeypair];

  if (params.asset === 'SOL') {
    if (hotWallet) {
      tx.feePayer = hotWallet.publicKey;
      signers.unshift(hotWallet);
    }
    const netLamports = Math.max(0, Math.floor(params.netCryptoAmount * LAMPORTS_PER_SOL));
    const feeLamports = Math.max(0, Math.floor(params.feeCryptoAmount * LAMPORTS_PER_SOL));
    if (netLamports > 0) {
      tx.add(
        SystemProgram.transfer({
          fromPubkey: depositKeypair.publicKey,
          toPubkey: vault,
          lamports: netLamports,
        })
      );
    }
    if (feeLamports > 0) {
      tx.add(
        SystemProgram.transfer({
          fromPubkey: depositKeypair.publicKey,
          toPubkey: treasury,
          lamports: feeLamports,
        })
      );
    }
  } else {
    const feePayer = hotWallet ?? depositKeypair;
    if (hotWallet) {
      tx.feePayer = hotWallet.publicKey;
      signers.unshift(hotWallet);
    }

    const mint = new PublicKey(params.asset === 'USDC' ? config.usdcMint : config.usdtMint);
    const decimals = 6;
    const senderAta = getAssociatedTokenAddressSync(mint, depositKeypair.publicKey);
    const vaultAta = getAssociatedTokenAddressSync(mint, vault);
    const treasuryAta = getAssociatedTokenAddressSync(mint, treasury);

    // Clamp to exact on-chain raw token units so rounding never causes insufficient funds
    const senderBal = await conn.getTokenAccountBalance(senderAta);
    const availableRaw = BigInt(senderBal.value.amount);
    if (availableRaw <= 0n) {
      throw new Error(`No ${params.asset} token balance available to sweep`);
    }

    const requestedFeeRaw = BigInt(Math.max(0, Math.floor(params.feeCryptoAmount * 10 ** decimals)));
    const feeRaw = requestedFeeRaw > availableRaw ? availableRaw : requestedFeeRaw;
    const requestedNetRaw = BigInt(Math.max(0, Math.floor(params.netCryptoAmount * 10 ** decimals)));
    const maxNetRaw = availableRaw - feeRaw;
    const netRaw = feeRaw === 0n ? availableRaw : requestedNetRaw > maxNetRaw ? maxNetRaw : requestedNetRaw;

    if (netRaw > 0n) {
      tx.add(
        createAssociatedTokenAccountIdempotentInstruction(
          feePayer.publicKey,
          vaultAta,
          vault,
          mint
        ),
        createTransferInstruction(senderAta, vaultAta, depositKeypair.publicKey, netRaw)
      );
    }
    if (feeRaw > 0n) {
      tx.add(
        createAssociatedTokenAccountIdempotentInstruction(
          feePayer.publicKey,
          treasuryAta,
          treasury,
          mint
        ),
        createTransferInstruction(senderAta, treasuryAta, depositKeypair.publicKey, feeRaw)
      );
    }
  }

  const signature = await sendAndConfirmTransaction(conn, tx, signers, {
    commitment: 'confirmed',
  });

  return {
    signature,
    explorerUrl: getSolanaExplorerUrl(config.solanaNetwork, signature),
  };
}
