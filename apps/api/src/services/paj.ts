import crypto from 'node:crypto';
import { SpreeDb } from '../db.js';
import {
  ComputeBudgetProgram,
  Connection,
  PublicKey,
  sendAndConfirmTransaction,
  Transaction,
} from '@solana/web3.js';
import {
  createAssociatedTokenAccountIdempotentInstruction,
  createTransferInstruction,
  getAssociatedTokenAddressSync,
} from '@solana/spl-token';
import {
  Chain,
  createOfframpOrder,
  Currency,
  Environment,
  getBanks,
  getTransaction,
  initializeSDK,
  initiate,
  resolveBankAccount,
  verify,
} from 'paj_ramp';
import { BankAccountLookupResult, NigerianBank, PayoutProviderName } from '@spree/shared';
import { AppConfig } from '../config.js';
import { parseHotWalletKeypair } from './solana.js';
import {
  LocalNombaSimulatorAdapter,
  NIGERIAN_FALLBACK_BANKS,
  NombaPayoutRequest,
  NombaPayoutResult,
  NombaTransferAdapter,
} from './nomba.js';

const SOLANA_MAINNET_USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const SESSION_CACHE_MS = 60_000;
const LOOKUP_CACHE_MS = 10 * 60_000;
// Small priority fee so the hot-wallet USDC transfer lands in the next blocks under load
const HOT_WALLET_PRIORITY_MICROLAMPORTS = 50_000;

interface PajSessionRow {
  id: string;
  email: string;
  env: string;
  session_token: string;
  expires_at: string | Date;
  is_active: number | boolean;
  created_at: string | Date;
}

interface PajBankItem {
  id: string;
  name: string;
  code?: string;
  country?: string;
}

export interface PajOperatorStatus {
  configured: boolean;
  env: 'staging' | 'production';
  operatorEmail: string;
  sessionActive: boolean;
  expiresAt: string | null;
  hotWalletConfigured: boolean;
  hotWalletPublicKey: string | null;
}

/**
 * PAJ Cash Solana-to-NGN Offramp Adapter (reusing Payora's paj_ramp pattern).
 * Uses ONE backend Operator Session (verified once via email OTP, persisted in SQLite)
 * so shoppers never see an OTP and can pay any Nigerian bank account in 1 click.
 */
export class PajCashAdapter implements NombaTransferAdapter {
  readonly providerName: PayoutProviderName;
  private readonly fallback = new LocalNombaSimulatorAdapter();
  private cachedBanks: { items: PajBankItem[]; expiresAt: number } | null = null;
  private cachedSession: { row: PajSessionRow | null; expiresAt: number } | null = null;
  private readonly lookupCache = new Map<string, { result: BankAccountLookupResult; expiresAt: number }>();
  private connection: Connection | null = null;

  constructor(
    private readonly db: SpreeDb,
    private readonly config: AppConfig
  ) {
    this.providerName = config.pajEnv === 'production' ? 'paj-production' : 'paj-staging';
    initializeSDK(
      config.pajEnv === 'production' ? Environment.Production : Environment.Staging
    );
  }

  private async getActiveSession(): Promise<PajSessionRow | null> {
    const now = Date.now();
    if (this.cachedSession && this.cachedSession.expiresAt > now) {
      const row = this.cachedSession.row;
      if (!row || this.sessionExpiryMs(row) > now) return row;
    }
    const row = await this.loadActiveSession();
    this.cachedSession = { row, expiresAt: now + SESSION_CACHE_MS };
    return row;
  }

  private sessionExpiryMs(row: PajSessionRow): number {
    return row.expires_at instanceof Date ? row.expires_at.getTime() : Date.parse(row.expires_at);
  }

  async hasActiveSession(): Promise<boolean> {
    return Boolean(await this.getActiveSession());
  }

  private async loadActiveSession(): Promise<PajSessionRow | null> {
    const activeLiteral = this.db.dialect === 'postgres' ? 'TRUE' : '1';
    const row = await this.db.get<PajSessionRow>(
      `SELECT * FROM paj_operator_sessions
       WHERE env = ? AND is_active = ${activeLiteral}
       ORDER BY created_at DESC LIMIT 1`,
      [this.config.pajEnv]
    );

    if (!row) return null;
    const expiresMs =
      row.expires_at instanceof Date ? row.expires_at.getTime() : Date.parse(row.expires_at);
    if (expiresMs <= Date.now()) return null;
    return row;
  }

  async getOperatorStatus(): Promise<PajOperatorStatus> {
    const session = await this.getActiveSession();
    const kp = parseHotWalletKeypair(this.config.hotWalletSecret);
    const hotWalletPublicKey = kp ? kp.publicKey.toBase58() : null;
    const expiresAt = session
      ? session.expires_at instanceof Date
        ? session.expires_at.toISOString()
        : session.expires_at
      : null;

    return {
      configured: Boolean(this.config.pajApiKey),
      env: this.config.pajEnv,
      operatorEmail: this.config.pajOperatorEmail,
      sessionActive: Boolean(session),
      expiresAt,
      hotWalletConfigured: Boolean(hotWalletPublicKey),
      hotWalletPublicKey,
    };
  }

  async fetchOrderStatus(orderId: string): Promise<{ status: string; raw: unknown }> {
    const session = await this.getActiveSession();
    if (!session) throw new Error('No active PAJ operator session');
    const tx = await getTransaction(session.session_token, orderId);
    return { status: String(tx.status || 'UNKNOWN').toUpperCase(), raw: tx };
  }

  async initiateOperatorOtp(emailOverride?: string): Promise<{
    sent: boolean;
    email: string;
    env: 'staging' | 'production';
    raw: unknown;
  }> {
    const email = (emailOverride?.trim() || this.config.pajOperatorEmail).trim();
    if (!this.config.pajApiKey) {
      throw new Error('PAJ_API_KEY is not configured in .env');
    }
    if (!email) {
      throw new Error('Provide an operator email or set PAJ_OPERATOR_EMAIL in .env');
    }

    const res = await initiate(email, this.config.pajApiKey);
    return { sent: true, email, env: this.config.pajEnv, raw: res };
  }

  async verifyOperatorOtp(otp: string, emailOverride?: string): Promise<PajOperatorStatus> {
    const email = (emailOverride?.trim() || this.config.pajOperatorEmail).trim();
    if (!this.config.pajApiKey) {
      throw new Error('PAJ_API_KEY is not configured in .env');
    }
    if (!email) {
      throw new Error('Provide an operator email or set PAJ_OPERATOR_EMAIL in .env');
    }

    const deviceInfo = {
      uuid: crypto.randomUUID(),
      device: 'spree-server',
      os: process.platform,
      browser: 'node-fastify',
      ip: '0.0.0.0',
    };

    const res = await verify(email, otp.trim(), deviceInfo, this.config.pajApiKey);
    const expiresAt = res.expiresAt
      ? new Date(res.expiresAt).toISOString()
      : new Date(Date.now() + 30 * 24 * 60 * 60_000).toISOString();

    const falseLiteral = this.db.dialect === 'postgres' ? 'FALSE' : '0';
    const trueLiteral = this.db.dialect === 'postgres' ? 'TRUE' : '1';

    await this.db.run(
      `UPDATE paj_operator_sessions SET is_active = ${falseLiteral} WHERE env = ?`,
      [this.config.pajEnv]
    );

    await this.db.run(
      `INSERT INTO paj_operator_sessions (id, email, env, session_token, expires_at, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, ${trueLiteral}, ?)`,
      [
        `paj_${crypto.randomBytes(6).toString('hex')}`,
        email,
        this.config.pajEnv,
        res.token,
        expiresAt,
        new Date().toISOString(),
      ]
    );

    this.cachedBanks = null;
    this.cachedSession = null;
    this.lookupCache.clear();
    return this.getOperatorStatus();
  }

  private async fetchRawPajBanks(token: string): Promise<PajBankItem[]> {
    if (this.cachedBanks && this.cachedBanks.expiresAt > Date.now()) {
      return this.cachedBanks.items;
    }
    const list = (await getBanks(token)) as unknown as PajBankItem[];
    if (Array.isArray(list) && list.length > 0) {
      this.cachedBanks = { items: list, expiresAt: Date.now() + 6 * 60 * 60_000 };
      return list;
    }
    return [];
  }

  async listBanks(): Promise<NigerianBank[]> {
    const session = await this.getActiveSession();
    if (!session) {
      return NIGERIAN_FALLBACK_BANKS;
    }
    try {
      const items = await this.fetchRawPajBanks(session.session_token);
      const valid = items
        .filter(
          (b): b is PajBankItem =>
            Boolean(b) &&
            b.id !== undefined &&
            b.id !== null &&
            String(b.id).trim().length > 0 &&
            typeof b.name === 'string' &&
            b.name.trim().length > 0
        )
        .map((b) => ({
          code: String(b.id).trim(),
          name: b.name.trim(),
        }));
      if (valid.length > 0) {
        return valid;
      }
    } catch {
      // Fall back to curated Nigerian bank list if PAJ bank fetch fails
    }
    return NIGERIAN_FALLBACK_BANKS;
  }

  async resolveBankCode(bankNameOrCode: string): Promise<NigerianBank> {
    const banks = (await this.listBanks()).filter(
      (b) => typeof b?.code === 'string' && typeof b?.name === 'string' && b.name.trim().length > 0
    );
    const clean = (bankNameOrCode ?? '').trim().toLowerCase();
    // Map gateway-branded virtual banks to their exact PAJ NIP institution names
    const normalizedClean =
      /flutterwave\s*mfb|\bok\s*mfb\b|\borokam\b/i.test(clean)
        ? 'orokam microfinance bank ltd'
        : /\bnomba\b|\bnombank\b/i.test(clean)
          ? 'nombank mfb'
          : clean;
    const byId = banks.find((b) => b.code.toLowerCase() === normalizedClean);
    if (byId) return byId;

    const exact = banks.find((b) => b.name.toLowerCase() === normalizedClean);
    if (exact) return exact;

    const fuzzy = banks.find(
      (b) =>
        b.name.toLowerCase().includes(normalizedClean) ||
        normalizedClean.includes(b.name.toLowerCase()) ||
        (b.aliases ?? []).some(
          (a) =>
            typeof a === 'string' &&
            (normalizedClean.includes(a.toLowerCase()) || a.toLowerCase().includes(normalizedClean))
        )
    );
    if (fuzzy) return fuzzy;

    // Cross-map standard Nigerian NIP code (e.g. "058" or "999992") to PAJ bank name/id
    const nipMatch = NIGERIAN_FALLBACK_BANKS.find((f) => f.code === (bankNameOrCode ?? '').trim());
    if (nipMatch) {
      const nipName = nipMatch.name.toLowerCase();
      const matchedInPaj = banks.find(
        (b) =>
          b.name.toLowerCase().includes(nipName) ||
          nipName.includes(b.name.toLowerCase()) ||
          (nipMatch.aliases ?? []).some((a) => b.name.toLowerCase().includes(a.toLowerCase()))
      );
      if (matchedInPaj) return matchedInPaj;
    }

    return banks[0] ?? NIGERIAN_FALLBACK_BANKS[0];
  }

  private async tryResolvePajAccount(
    token: string,
    bank: NigerianBank,
    accountNumber: string
  ): Promise<BankAccountLookupResult | null> {
    try {
      const resolved = await resolveBankAccount(token, bank.code, accountNumber);
      if (resolved?.accountName) {
        return {
          accountNumber: resolved.accountNumber || accountNumber,
          bankCode: resolved.bank?.id || bank.code,
          bankName: resolved.bank?.name || bank.name,
          accountName: resolved.accountName,
          verified: true,
          provider: this.providerName,
        };
      }
    } catch {
      // Account does not belong to this bank
    }
    return null;
  }

  async lookupBankAccount(input: {
    accountNumber: string;
    bankCode: string;
    merchantHint?: string;
  }): Promise<BankAccountLookupResult> {
    const cleanAccount = input.accountNumber.trim();
    const isSandboxDemoAccount =
      cleanAccount === '0000000201' ||
      cleanAccount === '0000000202' ||
      cleanAccount === '0000000203';

    const session = await this.getActiveSession();
    if (!session || isSandboxDemoAccount) {
      return this.fallback.lookupBankAccount(input);
    }

    // The popup verifies the account before Pay is tapped; reuse that result at send time.
    const requestedKey = `${input.bankCode.trim().toLowerCase()}|${cleanAccount}`;
    const cached = this.lookupCache.get(requestedKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.result;
    }
    const result = await this.lookupBankAccountUncached(session, input.bankCode, cleanAccount, input.merchantHint);
    const entry = { result, expiresAt: Date.now() + LOOKUP_CACHE_MS };
    this.lookupCache.set(requestedKey, entry);
    this.lookupCache.set(`${result.bankCode.trim().toLowerCase()}|${result.accountNumber}`, entry);
    if (this.lookupCache.size > 2_000) {
      const now = Date.now();
      for (const [key, value] of this.lookupCache) {
        if (value.expiresAt <= now) this.lookupCache.delete(key);
      }
    }
    return result;
  }

  private async lookupBankAccountUncached(
    session: PajSessionRow,
    bankCode: string,
    cleanAccount: string,
    merchantHint?: string
  ): Promise<BankAccountLookupResult> {
    const input = { bankCode, merchantHint };
    const primaryBank = await this.resolveBankCode(input.bankCode);
    const primaryMatch = await this.tryResolvePajAccount(
      session.session_token,
      primaryBank,
      cleanAccount
    );
    if (primaryMatch) return primaryMatch;

    // If a gateway page sidebar (e.g. "Pay with OPay" on Flutterwave) caused the wrong bank
    // to be picked, probe the common Nigerian virtual-account issuer banks in parallel.
    const virtualIssuerQueries = [
      'Orokam Microfinance Bank Ltd',
      'Nombank MFB',
      'Wema Bank',
      'Flutterwave Technology Solutions Limited',
      'Nomba Financial Services Limited',
      'STERLING BANK',
      'PROVIDUS BANK',
      'PAYSTACK-TITAN',
      'Safe Haven MFB',
      'Globus Bank',
      'Cashconnect',
      'Parallex Bank',
      '9Payment Service Bank',
      'VFD Microfinance',
      'Moniepoint',
      'Titan Trust Bank',
    ];

    const candidateBanks: NigerianBank[] = [];
    const seen = new Set<string>([primaryBank.code]);
    for (const q of virtualIssuerQueries) {
      const b = await this.resolveBankCode(q);
      if (b && !seen.has(b.code)) {
        seen.add(b.code);
        candidateBanks.push(b);
      }
    }

    const probeResults = await Promise.all(
      candidateBanks.map((b) => this.tryResolvePajAccount(session.session_token, b, cleanAccount))
    );
    const recovered = probeResults.find((r): r is BankAccountLookupResult => r !== null);
    if (recovered) {
      return recovered;
    }

    console.warn(
      `[spree-lookup] unverified account=${cleanAccount} requestedBank=${input.bankCode} resolvedPrimary=${primaryBank.name} hint=${input.merchantHint ?? ''}`
    );

    throw new Error(
      `Could not verify account ${cleanAccount} (${primaryBank.name}). Check that the bank transfer details are still active.`
    );
  }

  private async fulfillPajOrderFromHotWallet(
    pajDepositAddress: string,
    usdcAmount: number
  ): Promise<string> {
    const hotWallet = parseHotWalletKeypair(this.config.hotWalletSecret);
    if (!hotWallet) throw new Error('Invalid SPREE_HOT_WALLET_SECRET');
    this.connection ??= new Connection(this.config.solanaRpcUrl, 'confirmed');
    const conn = this.connection;
    const mint = new PublicKey(
      this.config.solanaNetwork === 'mainnet-beta'
        ? SOLANA_MAINNET_USDC_MINT
        : this.config.usdcMint
    );
    const destination = new PublicKey(pajDepositAddress);
    const fromAta = getAssociatedTokenAddressSync(mint, hotWallet.publicKey);
    const toAta = getAssociatedTokenAddressSync(mint, destination);

    const rawAmount = BigInt(Math.max(1, Math.round(usdcAmount * 1_000_000)));

    const tx = new Transaction().add(
      ComputeBudgetProgram.setComputeUnitLimit({ units: 60_000 }),
      ComputeBudgetProgram.setComputeUnitPrice({ microLamports: HOT_WALLET_PRIORITY_MICROLAMPORTS }),
      createAssociatedTokenAccountIdempotentInstruction(
        hotWallet.publicKey,
        toAta,
        destination,
        mint
      ),
      createTransferInstruction(fromAta, toAta, hotWallet.publicKey, rawAmount)
    );

    try {
      return await sendAndConfirmTransaction(conn, tx, [hotWallet], { commitment: 'confirmed' });
    } catch (err) {
      // Balance is no longer pre-checked on every send (saves an RPC round trip);
      // keep the clear operator message when the hot wallet is short.
      const msg = err instanceof Error ? err.message : String(err);
      if (/insufficient funds|0x1\b/i.test(msg)) {
        throw new Error(
          `Hot wallet (${hotWallet.publicKey.toBase58()}) does not have the ${usdcAmount} USDC PAJ requires to settle this transfer. Top up the hot wallet with Mainnet USDC first.`
        );
      }
      throw err;
    }
  }

  async sendBankTransfer(input: NombaPayoutRequest): Promise<NombaPayoutResult> {
    // Preserve official sandbox failure/pending demo test accounts seamlessly
    if (
      input.simulatePending ||
      input.accountNumber === '0000000202' ||
      input.accountNumber === '0000000203'
    ) {
      return this.fallback.sendBankTransfer(input);
    }

    const session = await this.getActiveSession();
    if (!session) {
      return this.fallback.sendBankTransfer(input);
    }

    try {
      const bank = await this.resolveBankCode(input.bankCode);
      const order = await createOfframpOrder(
        {
          bank: bank.code,
          accountNumber: input.accountNumber,
          currency: Currency.NGN,
          fiatAmount: input.amountNgn,
          mint: SOLANA_MAINNET_USDC_MINT,
          chain: Chain.SOLANA,
          description: input.narration,
          webhookURL: this.config.pajWebhookUrl,
        },
        session.session_token
      );

      if (this.config.hotWalletSecret && order.address && order.amount > 0) {
        const sig = await this.fulfillPajOrderFromHotWallet(order.address, order.amount);
        return {
          status: 'TRANSFER_PENDING',
          nombaOrderId: order.id,
          provider: this.providerName,
          message: `Transfer of ₦${order.fiatAmount.toLocaleString()} is on the way to ${input.accountName} (tx ${sig.slice(0, 8)}...).`,
        };
      }

      return {
        status: 'TRANSFER_PENDING',
        nombaOrderId: order.id,
        provider: this.providerName,
        message: `Transfer queued for ₦${order.fiatAmount.toLocaleString()} to ${input.accountName}.`,
      };
    } catch (err) {
      return {
        status: 'TRANSFER_FAILED',
        nombaOrderId: null,
        provider: this.providerName,
        message:
          err instanceof Error
            ? err.message
            : 'Transfer could not be completed: balance restored',
      };
    }
  }
}
