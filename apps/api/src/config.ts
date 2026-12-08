import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Keypair, PublicKey } from '@solana/web3.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../.env') });

function resolveValidSolanaAddress(raw: string | undefined, seedLabel: string): string {
  if (raw) {
    try {
      return new PublicKey(raw).toBase58();
    } catch {
      // Fall back to deterministic devnet-safe address when placeholder is in .env
    }
  }
  const seed = new Uint8Array(32);
  for (let i = 0; i < Math.min(seedLabel.length, 32); i++) {
    seed[i] = seedLabel.charCodeAt(i);
  }
  return Keypair.fromSeed(seed).publicKey.toBase58();
}

export interface AppConfig {
  port: number;
  host: string;
  corsOrigin: string;
  databaseUrl: string;
  neonAuthUrl: string;
  neonAuthJwksUrl: string;
  resendApiKey: string;
  resendFromEmail: string;
  sqlitePath: string;
  walletEncryptionSecret: string;
  coingeckoApiKey: string;
  coingeckoPlan: 'pro' | 'demo';
  solanaRpcUrl: string;
  solanaNetwork: 'devnet' | 'mainnet-beta';
  heliusApiKey: string;
  heliusWebhookUrl: string;
  heliusWebhookSecret: string;
  fundingVaultAddress: string;
  treasuryWalletAddress: string;
  usdcMint: string;
  usdtMint: string;
  platformFeeBps: number;
  platformMinFeeUsd: number;
  ngnRateMarkup: number;
  payoutProvider: 'auto' | 'paj' | 'nomba' | 'simulator';
  pajEnv: 'staging' | 'production';
  pajApiKey: string;
  pajOperatorEmail: string;
  pajWebhookUrl: string;
  hotWalletSecret: string;
  nombaEnv: 'sandbox' | 'live';
  nombaClientId: string;
  nombaClientSecret: string;
  nombaAccountId: string;
  nombaWebhookSecret: string;
  adminApiKey: string;
}

function extractHeliusApiKey(rpcUrl: string): string {
  try {
    const u = new URL(rpcUrl);
    if (u.hostname.includes('helius')) {
      return u.searchParams.get('api-key')?.trim() ?? '';
    }
  } catch {
    // ignore invalid URL
  }
  return '';
}

export function loadConfig(): AppConfig {
  const plan = process.env.COINGECKO_API_PLAN === 'demo' ? 'demo' : 'pro';
  const rawPayout = (process.env.PAYOUT_PROVIDER ?? 'auto').trim().toLowerCase();
  const payoutProvider: AppConfig['payoutProvider'] =
    rawPayout === 'paj' || rawPayout === 'nomba' || rawPayout === 'simulator'
      ? rawPayout
      : 'auto';
  const solanaRpcUrl = process.env.SOLANA_RPC_URL ?? 'https://api.devnet.solana.com';
  const heliusApiKey =
    process.env.HELIUS_API_KEY?.trim() || extractHeliusApiKey(solanaRpcUrl);

  return {
    port: Number(process.env.PORT ?? 4000),
    host: process.env.HOST ?? '0.0.0.0',
    corsOrigin: process.env.CORS_ORIGIN ?? '*',
    databaseUrl: process.env.DATABASE_URL?.trim() ?? '',
    neonAuthUrl: process.env.NEON_AUTH_URL?.trim().replace(/\/+$/, '') ?? '',
    neonAuthJwksUrl:
      process.env.NEON_AUTH_JWKS_URL?.trim() ||
      (process.env.NEON_AUTH_URL?.trim()
        ? `${process.env.NEON_AUTH_URL.trim().replace(/\/+$/, '')}/.well-known/jwks.json`
        : ''),
    resendApiKey: process.env.RESEND_API_KEY?.trim() ?? '',
    resendFromEmail:
      process.env.RESEND_FROM_EMAIL?.trim() || 'SPREE <onboarding@resend.dev>',
    sqlitePath: process.env.SQLITE_PATH ?? path.resolve(__dirname, '../data/spree.db'),
    walletEncryptionSecret:
      process.env.WALLET_ENCRYPTION_SECRET?.trim() || 'spree-dev-local-wallet-key-32bytes',
    coingeckoApiKey: process.env.COINGECKO_API_KEY?.trim() ?? '',
    coingeckoPlan: plan,
    solanaRpcUrl,
    solanaNetwork: process.env.SOLANA_NETWORK === 'mainnet-beta' ? 'mainnet-beta' : 'devnet',
    heliusApiKey,
    heliusWebhookUrl: process.env.HELIUS_WEBHOOK_URL?.trim() ?? '',
    heliusWebhookSecret: process.env.HELIUS_WEBHOOK_SECRET?.trim() ?? '',
    fundingVaultAddress: resolveValidSolanaAddress(
      process.env.SPREE_FUNDING_VAULT_ADDRESS,
      'spree-devnet-funding-vault-v1'
    ),
    treasuryWalletAddress: resolveValidSolanaAddress(
      process.env.SPREE_TREASURY_WALLET_ADDRESS,
      'spree-devnet-treasury-fee-v1'
    ),
    usdcMint:
      process.env.SOLANA_USDC_MINT ?? '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU',
    usdtMint:
      process.env.SOLANA_USDT_MINT ?? 'EJwZgeZrdC8TXTQbQBoL6bfuAnFUUy1PVCMB4DYPzVaS',
    platformFeeBps: Number(process.env.PLATFORM_FEE_BPS ?? 100),
    platformMinFeeUsd: Number(process.env.PLATFORM_MIN_FEE_USD ?? 0.1),
    ngnRateMarkup:
      process.env.NGN_RATE_MARKUP?.trim() && Number.isFinite(Number(process.env.NGN_RATE_MARKUP))
        ? Number(process.env.NGN_RATE_MARKUP)
        : 80,
    payoutProvider,
    pajEnv: process.env.PAJ_ENV === 'production' ? 'production' : 'staging',
    pajApiKey: process.env.PAJ_API_KEY?.trim() ?? '',
    pajOperatorEmail: process.env.PAJ_OPERATOR_EMAIL?.trim() ?? '',
    pajWebhookUrl:
      process.env.PAJ_WEBHOOK_URL?.trim() || 'http://localhost:4000/api/webhooks/paj',
    hotWalletSecret: process.env.SPREE_HOT_WALLET_SECRET?.trim() ?? '',
    nombaEnv: process.env.NOMBA_ENV === 'live' ? 'live' : 'sandbox',
    nombaClientId: process.env.NOMBA_CLIENT_ID?.trim() ?? '',
    nombaClientSecret: process.env.NOMBA_CLIENT_SECRET?.trim() ?? '',
    nombaAccountId: process.env.NOMBA_ACCOUNT_ID?.trim() ?? '',
    nombaWebhookSecret: process.env.NOMBA_WEBHOOK_SECRET?.trim() ?? '',
    adminApiKey: process.env.ADMIN_API_KEY?.trim() ?? '',
  };
}
