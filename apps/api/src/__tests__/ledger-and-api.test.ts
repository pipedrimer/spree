import Fastify from 'fastify';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PublicKey } from '@solana/web3.js';
import { calculateFundingFee, parseNigerianVendorText } from '@spree/shared';
import { loadConfig } from '../config.js';
import { openDatabase } from '../db.js';
import { registerTransferRoutes } from '../routes/transfers.js';
import { CoinGeckoService } from '../services/coingecko.js';
import { BrandedEmailService } from '../services/email.js';
import { LedgerService } from '../services/ledger.js';
import { NeonAuthService } from '../services/neonAuth.js';
import { LocalNombaSimulatorAdapter } from '../services/nomba.js';
import { PajCashAdapter } from '../services/paj.js';
import { buildServer } from '../server.js';

class StubCoinGeckoService extends CoinGeckoService {
  override async getSimplePrices() {
    return {
      plan: 'pro' as const,
      data: {
        solana: {
          usd: 200,
          ngn: 320_000,
          eur: 184,
          gbp: 158,
          cad: 278,
          aud: 308,
          jpy: 30_200,
          php: 11_640,
          myr: 890,
          usd_24h_change: 4.2,
        },
        'usd-coin': {
          usd: 1.0,
          ngn: 1600,
          eur: 0.92,
          gbp: 0.79,
          cad: 1.39,
          aud: 1.54,
          jpy: 151,
          php: 58.2,
          myr: 4.45,
          usd_24h_change: 0.01,
        },
        tether: {
          usd: 1.0,
          ngn: 1600,
          eur: 0.92,
          gbp: 0.79,
          cad: 1.39,
          aud: 1.54,
          jpy: 151,
          php: 58.2,
          myr: 4.45,
          usd_24h_change: -0.01,
        },
      },
    };
  }
}

describe('Spree Nigeria: Generated Solana Wallet & Nomba Bank Transfer Engine', () => {
  const closers: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (closers.length > 0) {
      const fn = closers.pop()!;
      await fn();
    }
  });

  async function createTestApp(overrides: Partial<ReturnType<typeof loadConfig>> = {}) {
    const config = {
      ...loadConfig(),
      databaseUrl: '',
      neonAuthUrl: '',
      neonAuthJwksUrl: '',
      pajApiKey: '',
      resendApiKey: '',
      nombaWebhookSecret: '',
      adminApiKey: '',
      sqlitePath: ':memory:',
      solanaNetwork: 'devnet' as const,
      platformFeeBps: 100,
      platformMinFeeUsd: 0.1,
      ngnRateMarkup: 0,
      ...overrides,
    };
    const coingecko = new StubCoinGeckoService(config);
    const nomba = new LocalNombaSimulatorAdapter();
    const ctx = await buildServer({ config, coingecko, nomba });
    closers.push(async () => {
      await ctx.app.close();
    });
    return ctx;
  }

  it('computes explicit funding fee split with 1% rate and minimum floor', () => {
    const small = calculateFundingFee(5, 100, 0.1);
    expect(small.platformFeeUsd).toBe(0.1);
    expect(small.totalChargeUsd).toBe(5.1);

    const standard = calculateFundingFee(100, 100, 0.1);
    expect(standard.netFundingUsd).toBe(100);
    expect(standard.platformFeeUsd).toBe(1);
    expect(standard.totalChargeUsd).toBe(101);
  });

  it('parses messy Nigerian WhatsApp / Instagram vendor texts via Smart Paste', () => {
    const sampleBanks = [
      { code: '679be2527f99f556d77b8cc1', name: 'Guaranty Trust Bank' },
      { code: 'opay_id', name: 'OPay Digital Services' },
      { code: 'mp_id', name: 'Moniepoint MFB' },
    ];
    const r1 = parseNigerianVendorText('Send 18,500 to 0000000201 GTBank - Buka Bistro', sampleBanks);
    expect(r1.accountNumber).toBe('0000000201');
    expect(r1.ngnAmount).toBe(18500);
    expect(r1.bankCode).toBe('679be2527f99f556d77b8cc1');
    expect(r1.narration).toBe('Buka Bistro');

    const r2 = parseNigerianVendorText('Pay 24.5k to 8123456789 OPay', sampleBanks);
    expect(r2.accountNumber).toBe('8123456789');
    expect(r2.ngnAmount).toBe(24500);
    expect(r2.bankCode).toBe('opay_id');
  });

  it('signs up with Name+Email, generates valid Solana deposit wallet, credits idempotent deposit, and pays Paystack/shop via Nomba', async () => {
    const { app } = await createTestApp();

    // 1) Frictionless Name + Email signup (no wallet connect, no heavy KYC)
    const signupRes = await app.inject({
      method: 'POST',
      url: '/api/auth/signup',
      payload: { fullName: 'Chidi Okafor', email: 'chidi@spree.ng' },
    });
    expect(signupRes.statusCode).toBe(200);
    const { account, isNewUser } = signupRes.json();
    expect(isNewUser).toBe(true);
    expect(account.fullName).toBe('Chidi Okafor');
    // Confirm the generated deposit address is a real Base58 Solana public key
    expect(() => new PublicKey(account.depositWalletAddress)).not.toThrow();

    // 2) Live CoinGecko NGN -> USD quote (₦80,000 / ₦1,600 = $50.00)
    const quoteRes = await app.inject({
      method: 'GET',
      url: '/api/market/quote?amount=80000&currency=NGN',
    });
    expect(quoteRes.statusCode).toBe(200);
    expect(quoteRes.json().usdEquivalent).toBe(50);
    expect(quoteRes.json().ngnPerUsdRate).toBe(1600);
    expect(quoteRes.json().attribution.text).toBe('Data provided by CoinGecko');

    // 3) Fund generated Solana deposit wallet ($100 spending credit + $1.50 treasury fee, idempotent)
    const sig = 'devnet_demo_unique_deposit_001';
    const dep1 = await app.inject({
      method: 'POST',
      url: '/api/funding/claim',
      payload: {
        userId: account.userId,
        asset: 'USDC',
        netFundingUsd: 100,
        depositSignature: sig,
        useDevnetDemo: true,
      },
    });
    expect(dep1.statusCode).toBe(200);
    expect(dep1.json().funding.netFundingUsd).toBe(100);
    expect(dep1.json().funding.platformFeeUsd).toBe(1);
    expect(dep1.json().account.availableBalanceUsd).toBe(100);

    // Replay same deposit signature -> idempotent, never double credits
    const depReplay = await app.inject({
      method: 'POST',
      url: '/api/funding/claim',
      payload: {
        userId: account.userId,
        asset: 'USDC',
        netFundingUsd: 100,
        depositSignature: sig,
        useDevnetDemo: true,
      },
    });
    expect(depReplay.json().duplicate).toBe(true);
    expect(depReplay.json().account.availableBalanceUsd).toBe(100);

    // 4) Nomba bank list + NUBAN Account Name Lookup
    const lookupRes = await app.inject({
      method: 'POST',
      url: '/api/transfers/lookup',
      payload: { accountNumber: '0000000201', bankCode: '100039', merchantHint: 'Kanso Lagos' },
    });
    expect(lookupRes.statusCode).toBe(200);
    expect(lookupRes.json().accountName).toContain('PAYSTACK');

    // 5) Send exact ₦80,000 ($50 USD) NIP transfer via Nomba to Paystack checkout
    //    1% transaction fee ($0.50) is added ON TOP -> total debit $50.50, merchant receives exact ₦80,000
    const payRes = await app.inject({
      method: 'POST',
      url: '/api/transfers/send',
      payload: {
        userId: account.userId,
        merchantName: 'Kanso Lagos',
        channel: 'paystack',
        bankCode: '100039',
        accountNumber: '0000000201',
        ngnAmount: 80_000,
        idempotencyKey: 'paystack-order-001',
      },
    });
    expect(payRes.statusCode).toBe(200);
    const payData = payRes.json();
    expect(payData.transfer.status).toBe('TRANSFER_SUCCESS');
    expect(payData.transfer.ngnAmount).toBe(80_000);
    expect(payData.transfer.usdAmount).toBe(50.5);
    expect(payData.quote.feeUsd).toBe(0.5);
    expect(payData.quote.totalUsdWithFee).toBe(50.5);
    expect(payData.transfer.senderName).toBe('Chidi Okafor');
    expect(payData.account.availableBalanceUsd).toBe(49.5);
    expect(payData.account.reservedBalanceUsd).toBe(0);
    expect(payData.account.totalPlatformFeesPaidUsd).toBe(1.5);

    // 6) CoinGecko "Then vs Now" receipt insight works on settled transfer
    const receiptRes = await app.inject({
      method: 'GET',
      url: `/api/market/receipt-then-vs-now/${payData.transfer.id}`,
    });
    expect(receiptRes.statusCode).toBe(200);
    expect(receiptRes.json().solAtPurchase).toBe(0.2525);
  });

  it('handles failed Nomba NIP transfers (0000000202) and async payout_refund webhooks without losing crypto', async () => {
    const { app } = await createTestApp();

    const signup = await app.inject({
      method: 'POST',
      url: '/api/auth/signup',
      payload: { fullName: 'Adaeze Bello', email: 'adaeze@spree.ng' },
    });
    const userId = signup.json().account.userId as string;

    await app.inject({
      method: 'POST',
      url: '/api/funding/claim',
      payload: {
        userId,
        asset: 'SOL',
        netFundingUsd: 100,
        depositSignature: 'devnet_demo_refund_test_001',
        useDevnetDemo: true,
      },
    });

    // 1) Immediate failure on Nomba test account 0000000202 -> auto-restores full $100
    const failedRes = await app.inject({
      method: 'POST',
      url: '/api/transfers/send',
      payload: {
        userId,
        merchantName: 'Buka Bistro Lekki',
        channel: 'restaurant',
        bankCode: '50515',
        accountNumber: '0000000202',
        ngnAmount: 32_000,
      },
    });
    expect(failedRes.statusCode).toBe(200);
    expect(failedRes.json().transfer.status).toBe('FUNDS_RELEASED');
    expect(failedRes.json().account.availableBalanceUsd).toBe(100);
    expect(failedRes.json().account.reservedBalanceUsd).toBe(0);

    // 2) Async PENDING_BILLING -> keeps $25.25 ($25 + 1% fee) reserved -> Nomba payout_refund webhook restores full $100
    const pendingRes = await app.inject({
      method: 'POST',
      url: '/api/transfers/send',
      payload: {
        userId,
        merchantName: 'Blenco Supermarket VI',
        channel: 'supermarket',
        bankCode: '058',
        accountNumber: '0000000203',
        ngnAmount: 40_000,
        simulatePending: true,
      },
    });
    expect(pendingRes.json().transfer.status).toBe('TRANSFER_PENDING');
    expect(pendingRes.json().transfer.ngnAmount).toBe(40_000);
    expect(pendingRes.json().account.availableBalanceUsd).toBe(74.75);
    expect(pendingRes.json().account.reservedBalanceUsd).toBe(25.25);

    const txRef = pendingRes.json().transfer.nombaTxRef as string;
    const webhookRes = await app.inject({
      method: 'POST',
      url: '/api/webhooks/nomba',
      payload: {
        event_type: 'payout_refund',
        data: { transaction: { merchantTxRef: txRef } },
      },
    });
    expect(webhookRes.statusCode).toBe(200);
    expect(webhookRes.json().transfer.status).toBe('TRANSFER_REFUNDED');
    expect(webhookRes.json().account.availableBalanceUsd).toBe(100);
    expect(webhookRes.json().account.reservedBalanceUsd).toBe(0);

    // Duplicate webhook delivery must be idempotent (never double credits to $125)
    const dupWebhook = await app.inject({
      method: 'POST',
      url: '/api/webhooks/nomba',
      payload: { eventType: 'payout_refund', nombaTxRef: txRef },
    });
    expect(dupWebhook.json().alreadyFinalized).toBe(true);
    expect(dupWebhook.json().account.availableBalanceUsd).toBe(100);

    // 3) PAJ Cash webhook (`COMPLETED`) settles pending transfer via nomba_order_id
    const pajPending = await app.inject({
      method: 'POST',
      url: '/api/transfers/send',
      payload: {
        userId,
        merchantName: 'Kanso Lagos',
        channel: 'paystack',
        bankCode: '100039',
        accountNumber: '0000000203',
        ngnAmount: 16_000,
        simulatePending: true,
      },
    });
    const orderId = pajPending.json().transfer.nombaOrderId as string;
    expect(pajPending.json().transfer.ngnAmount).toBe(16_000);
    expect(pajPending.json().account.availableBalanceUsd).toBe(89.9);
    expect(pajPending.json().account.reservedBalanceUsd).toBe(10.1);

    const pajComplete = await app.inject({
      method: 'POST',
      url: '/api/webhooks/paj',
      payload: { id: orderId, status: 'COMPLETED', transactionType: 'OFF_RAMP' },
    });
    expect(pajComplete.statusCode).toBe(200);
    expect(pajComplete.json().transfer.status).toBe('TRANSFER_SUCCESS');
    expect(pajComplete.json().account.availableBalanceUsd).toBe(89.9);
    expect(pajComplete.json().account.reservedBalanceUsd).toBe(0);
    expect(pajComplete.json().account.totalPlatformFeesPaidUsd).toBe(1.1);
  });

  it('rejects transfers below ₦500 minimum and transfers exceeding user dashboard balance', async () => {
    const { app } = await createTestApp();

    const signup = await app.inject({
      method: 'POST',
      url: '/api/auth/signup',
      payload: { fullName: 'Tunde Adeyemi', email: 'tunde@spree.ng' },
    });
    const userId = signup.json().account.userId as string;

    // Fund $10 USD (= ₦16,000 at stub ₦1,600/$1)
    await app.inject({
      method: 'POST',
      url: '/api/funding/claim',
      payload: {
        userId,
        asset: 'USDC',
        netFundingUsd: 10,
        depositSignature: 'devnet_demo_guardrail_001',
        useDevnetDemo: true,
      },
    });

    // 1) Below ₦500 minimum -> rejected with 400
    const tooSmallRes = await app.inject({
      method: 'POST',
      url: '/api/transfers/send',
      payload: {
        userId,
        merchantName: 'Corner Kiosk',
        channel: 'shop',
        bankCode: '058',
        accountNumber: '0000000201',
        ngnAmount: 499,
      },
    });
    expect(tooSmallRes.statusCode).toBe(400);

    // 2) Above user dashboard balance (₦16,500 > ₦16,000) -> rejected with 400
    const overBalanceRes = await app.inject({
      method: 'POST',
      url: '/api/transfers/send',
      payload: {
        userId,
        merchantName: 'Luxury Mart',
        channel: 'shop',
        bankCode: '058',
        accountNumber: '0000000201',
        ngnAmount: 16_500,
      },
    });
    expect(overBalanceRes.statusCode).toBe(400);
    expect(overBalanceRes.json().error).toMatch(/exceeds your Spree balance/i);

    // 3) Exactly ₦500 minimum within balance -> succeeds
    const minValidRes = await app.inject({
      method: 'POST',
      url: '/api/transfers/send',
      payload: {
        userId,
        merchantName: 'Corner Kiosk',
        channel: 'shop',
        bankCode: '058',
        accountNumber: '0000000201',
        ngnAmount: 500,
      },
    });
    expect(minValidRes.statusCode).toBe(200);
    expect(minValidRes.json().transfer.status).toBe('TRANSFER_SUCCESS');
  });

  it('enforces Neon Better Auth bearer tokens and blocks cross-user access when enabled', async () => {
    const config = {
      ...loadConfig(),
      databaseUrl: '',
      neonAuthUrl: 'https://example.neonauth.test/neondb/auth',
      neonAuthJwksUrl: 'https://example.neonauth.test/neondb/auth/.well-known/jwks.json',
      sqlitePath: ':memory:',
      solanaNetwork: 'devnet' as const,
      platformFeeBps: 100,
      platformMinFeeUsd: 0.1,
    };

    const stubNeonAuth = {
      enabled: true,
      async sendEmailOtp(email: string) {
        return { sent: true, email };
      },
      async verifyEmailOtp(email: string, otp: string) {
        if (otp !== '123456') throw new Error('Invalid code');
        return {
          authUserId: `auth_${email}`,
          email,
          name: 'Verified User',
          jwtToken: `jwt_for_${email}`,
          sessionCookie: `sess_for_${email}`,
        };
      },
      async verifyRequestAuth(headers: { authorization?: string }) {
        const token = headers.authorization?.replace(/^Bearer\s+/i, '').trim() ?? '';
        if (!token.startsWith('jwt_for_')) return null;
        const email = token.slice('jwt_for_'.length);
        return { user: { authUserId: `auth_${email}`, email } };
      },
    };

    const ctx = await buildServer({
      config,
      coingecko: new StubCoinGeckoService(config),
      nomba: new LocalNombaSimulatorAdapter(),
      neonAuth: stubNeonAuth as never,
    });
    closers.push(async () => {
      await ctx.app.close();
    });

    // 1) Verify OTP -> receives JWT + creates linked Spree wallet
    const verifyA = await ctx.app.inject({
      method: 'POST',
      url: '/api/auth/otp/verify',
      payload: { email: 'alice@spree.ng', otp: '123456', fullName: 'Alice' },
    });
    expect(verifyA.statusCode).toBe(200);
    const aliceId = verifyA.json().account.userId as string;
    const aliceJwt = verifyA.json().token as string;

    const verifyB = await ctx.app.inject({
      method: 'POST',
      url: '/api/auth/otp/verify',
      payload: { email: 'bob@spree.ng', otp: '123456', fullName: 'Bob' },
    });
    const bobJwt = verifyB.json().token as string;

    // 2) Missing token -> 401
    const noAuth = await ctx.app.inject({ method: 'GET', url: `/api/account/${aliceId}` });
    expect(noAuth.statusCode).toBe(401);

    // 3) Bob's valid JWT trying to read Alice's account -> 403 Forbidden
    const wrongUser = await ctx.app.inject({
      method: 'GET',
      url: `/api/account/${aliceId}`,
      headers: { authorization: `Bearer ${bobJwt}` },
    });
    expect(wrongUser.statusCode).toBe(403);

    // 4) Alice's valid JWT reading her own account -> 200 OK
    const okUser = await ctx.app.inject({
      method: 'GET',
      url: `/api/account/${aliceId}`,
      headers: { authorization: `Bearer ${aliceJwt}` },
    });
    expect(okUser.statusCode).toBe(200);
    expect(okUser.json().account.email).toBe('alice@spree.ng');
  });

  it('validates Helius webhook secret and matches user deposit addresses', async () => {
    const config = {
      ...loadConfig(),
      databaseUrl: '',
      neonAuthUrl: '',
      neonAuthJwksUrl: '',
      sqlitePath: ':memory:',
      solanaNetwork: 'devnet' as const,
      heliusWebhookSecret: 'test_helius_secret_xyz',
      platformFeeBps: 100,
      platformMinFeeUsd: 0.1,
    };
    const ctx = await buildServer({
      config,
      coingecko: new StubCoinGeckoService(config),
      nomba: new LocalNombaSimulatorAdapter(),
    });
    closers.push(async () => {
      await ctx.app.close();
    });

    const signup = await ctx.app.inject({
      method: 'POST',
      url: '/api/auth/signup',
      payload: { fullName: 'Helius Tester', email: 'helius@spree.ng' },
    });
    const addr = signup.json().account.depositWalletAddress as string;

    // 1) Missing/bad auth header -> 401
    const bad = await ctx.app.inject({
      method: 'POST',
      url: '/api/webhooks/helius',
      payload: [{ tokenTransfers: [{ toUserAccount: addr }] }],
    });
    expect(bad.statusCode).toBe(401);

    // 2) Valid Bearer secret -> 200 and matches 1 wallet
    const ok = await ctx.app.inject({
      method: 'POST',
      url: '/api/webhooks/helius',
      headers: { authorization: 'Bearer test_helius_secret_xyz' },
      payload: [{ tokenTransfers: [{ toUserAccount: addr }] }],
    });
    expect(ok.statusCode).toBe(200);
    expect(ok.json().matchedWallets).toBe(1);

    // 3) Unsigned Neon Auth email webhook -> 401
    const badEmailHook = await ctx.app.inject({
      method: 'POST',
      url: '/api/webhooks/neon-auth',
      payload: {
        event_type: 'send.otp',
        user: { email: 'helius@spree.ng' },
        event_data: { otp_code: '123456' },
      },
    });
    expect(badEmailHook.statusCode).toBe(401);
  });

  it('adds +80 Naira markup on top of CoinGecko NGN rate in quotes and health guard', async () => {
    const { app } = await createTestApp({ ngnRateMarkup: 80 });

    // Stub CoinGecko returns ₦1,600/$1 -> effective rate must be ₦1,680/$1
    const quoteRes = await app.inject({
      method: 'GET',
      url: '/api/market/quote?amount=16800&currency=NGN',
    });
    expect(quoteRes.statusCode).toBe(200);
    const quote = quoteRes.json();
    expect(quote.ngnPerUsdRate).toBe(1680);
    expect(quote.usdEquivalent).toBe(10);
    expect(quote.assets.USDC.priceInNgn).toBe(1680);
    expect(quote.assets.SOL.priceInNgn).toBe(336000);

    const guardRes = await app.inject({
      method: 'GET',
      url: '/api/market/health-guard',
    });
    expect(guardRes.statusCode).toBe(200);
    const guard = guardRes.json();
    expect(guard.ngnPerUsdRate).toBe(1680);
    expect(guard.signals.find((s: { asset: string }) => s.asset === 'USDC').priceNgn).toBe(1680);
  }, 15_000);

  it('guards admin PAJ routes, verifies payout webhooks, and accepts bumpa/selar/squad channels', async () => {
    const { app } = await createTestApp({
      adminApiKey: 'super-secret-admin-key',
      nombaWebhookSecret: 'nomba-hmac-secret',
    });

    // 1) PAJ operator routes reject missing/wrong admin key
    const unauthStatus = await app.inject({ method: 'GET', url: '/api/paj/status' });
    expect(unauthStatus.statusCode).toBe(401);

    const unauthOtp = await app.inject({
      method: 'POST',
      url: '/api/paj/initiate-otp',
      payload: { email: 'ops@spree.ng' },
    });
    expect(unauthOtp.statusCode).toBe(401);

    const authedStatus = await app.inject({
      method: 'GET',
      url: '/api/paj/status',
      headers: { 'x-spree-admin-key': 'super-secret-admin-key' },
    });
    expect(authedStatus.statusCode).toBe(200);

    // 2) Payout webhooks reject unverified requests
    const badNomba = await app.inject({
      method: 'POST',
      url: '/api/webhooks/nomba',
      payload: { eventType: 'payout_success', nombaTxRef: 'ref_123' },
    });
    expect(badNomba.statusCode).toBe(401);

    const badPaj = await app.inject({
      method: 'POST',
      url: '/api/webhooks/paj',
      payload: { id: 'paj_fake_order', status: 'COMPLETED' },
    });
    expect(badPaj.statusCode).toBe(401);

    // 3) Bumpa, Selar, and Squad channels are accepted by /api/transfers/send
    const signup = await app.inject({
      method: 'POST',
      url: '/api/auth/signup',
      payload: { fullName: 'Tunde Store', email: 'tunde@spree.ng' },
    });
    const userId = signup.json().account.userId as string;

    await app.inject({
      method: 'POST',
      url: '/api/funding/claim',
      payload: {
        userId,
        asset: 'USDC',
        netFundingUsd: 50,
        depositSignature: 'devnet_demo_channel_test_001',
        useDevnetDemo: true,
      },
    });

    for (const ch of ['bumpa', 'selar', 'squad'] as const) {
      const res = await app.inject({
        method: 'POST',
        url: '/api/transfers/send',
        payload: {
          userId,
          merchantName: `${ch} merchant`,
          merchantUrl: `https://checkout.${ch}.com/pay?token=${'x'.repeat(1200)}`,
          channel: ch,
          bankCode: '100039',
          accountNumber: '0000000201',
          ngnAmount: 1600,
        },
      });
      expect(res.statusCode).toBe(200);
      expect(res.json().transfer.channel).toBe(ch);
    }
  });

  it('preserves an existing user fullName on subsequent sign-ins without overwriting it', async () => {
    const { app } = await createTestApp();

    const first = await app.inject({
      method: 'POST',
      url: '/api/auth/signup',
      payload: { fullName: 'Ada Lovelace', email: 'ada@spree.ng' },
    });
    expect(first.statusCode).toBe(200);
    expect(first.json().isNewUser).toBe(true);
    expect(first.json().account.fullName).toBe('Ada Lovelace');

    // Returning user signs in again with a different or empty name -> original DB name stays intact
    const second = await app.inject({
      method: 'POST',
      url: '/api/auth/signup',
      payload: { fullName: 'Wrong Overwrite Name', email: 'ada@spree.ng' },
    });
    expect(second.statusCode).toBe(200);
    expect(second.json().isNewUser).toBe(false);
    expect(second.json().account.fullName).toBe('Ada Lovelace');
  });

  it('sends branded email receipts exactly once for deposits, completed payments, and refunds', async () => {
    const sent: Array<{ type: string; to: string; amount: number }> = [];
    const baseConfig = {
      ...loadConfig(),
      databaseUrl: '',
      neonAuthUrl: '',
      neonAuthJwksUrl: '',
      pajApiKey: '',
      resendApiKey: 're_test_key',
      nombaWebhookSecret: '',
      adminApiKey: '',
      sqlitePath: ':memory:',
      solanaNetwork: 'devnet' as const,
      platformFeeBps: 100,
      platformMinFeeUsd: 0.1,
      ngnRateMarkup: 0,
    };

    class SpyEmailService extends BrandedEmailService {
      override async sendDepositReceiptEmail(params: Parameters<BrandedEmailService['sendDepositReceiptEmail']>[0]) {
        sent.push({ type: 'deposit', to: params.to, amount: params.netFundingUsd });
        return { id: 're_dep_1' };
      }
      override async sendTransferReceiptEmail(params: Parameters<BrandedEmailService['sendTransferReceiptEmail']>[0]) {
        sent.push({ type: 'transfer', to: params.to, amount: params.ngnAmount });
        return { id: 're_txf_1' };
      }
      override async sendRefundReceiptEmail(params: Parameters<BrandedEmailService['sendRefundReceiptEmail']>[0]) {
        sent.push({ type: 'refund', to: params.to, amount: params.refundedUsd });
        return { id: 're_ref_1' };
      }
    }

    const ctx = await buildServer({
      config: baseConfig,
      coingecko: new StubCoinGeckoService(baseConfig),
      nomba: new LocalNombaSimulatorAdapter(),
      email: new SpyEmailService(baseConfig),
    });
    closers.push(async () => {
      await ctx.app.close();
    });

    const signup = await ctx.app.inject({
      method: 'POST',
      url: '/api/auth/signup',
      payload: { fullName: 'Receipt User', email: 'receipt@spree.ng' },
    });
    const userId = signup.json().account.userId as string;

    // 1) Deposit triggers deposit receipt once (replay does not double-send)
    await ctx.app.inject({
      method: 'POST',
      url: '/api/funding/claim',
      payload: {
        userId,
        asset: 'USDC',
        netFundingUsd: 50,
        depositSignature: 'sig_receipt_test_001',
        useDevnetDemo: true,
      },
    });
    await ctx.app.inject({
      method: 'POST',
      url: '/api/funding/claim',
      payload: {
        userId,
        asset: 'USDC',
        netFundingUsd: 50,
        depositSignature: 'sig_receipt_test_001',
        useDevnetDemo: true,
      },
    });

    // 2) Successful payment triggers transfer receipt
    await ctx.app.inject({
      method: 'POST',
      url: '/api/transfers/send',
      payload: {
        userId,
        merchantName: 'Kanso Lagos',
        channel: 'paystack',
        bankCode: '100039',
        accountNumber: '0000000201',
        ngnAmount: 16_000,
      },
    });

    // 3) Failed/refunded payment triggers refund receipt
    await ctx.app.inject({
      method: 'POST',
      url: '/api/transfers/send',
      payload: {
        userId,
        merchantName: 'Refund Merchant',
        channel: 'flutterwave',
        bankCode: '035',
        accountNumber: '0000000202',
        ngnAmount: 8_000,
      },
    });

    expect(sent).toEqual([
      { type: 'deposit', to: 'receipt@spree.ng', amount: 50 },
      { type: 'transfer', to: 'receipt@spree.ng', amount: 16_000 },
      { type: 'refund', to: 'receipt@spree.ng', amount: 5.05 },
    ]);
  });

  it('reconciles concurrent webhook/status-poll settlement calls cleanly without duplicate ledger entries or receipts', async () => {
    const receiptCalls: string[] = [];
    const baseConfig = {
      ...loadConfig(),
      databaseUrl: '',
      neonAuthUrl: '',
      neonAuthJwksUrl: '',
      pajApiKey: '',
      resendApiKey: 're_test_key',
      nombaWebhookSecret: '',
      adminApiKey: '',
      sqlitePath: ':memory:',
      solanaNetwork: 'devnet' as const,
      platformFeeBps: 100,
      platformMinFeeUsd: 0.1,
      ngnRateMarkup: 0,
    };

    class CountingEmailService extends BrandedEmailService {
      override async sendTransferReceiptEmail(params: Parameters<BrandedEmailService['sendTransferReceiptEmail']>[0]) {
        receiptCalls.push(params.to);
        return { id: 're_race_1' };
      }
    }

    const ctx = await buildServer({
      config: baseConfig,
      coingecko: new StubCoinGeckoService(baseConfig),
      nomba: new LocalNombaSimulatorAdapter(),
      email: new CountingEmailService(baseConfig),
    });
    closers.push(async () => {
      await ctx.app.close();
    });

    const signup = await ctx.app.inject({
      method: 'POST',
      url: '/api/auth/signup',
      payload: { fullName: 'Race User', email: 'race@spree.ng' },
    });
    const userId = signup.json().account.userId as string;

    await ctx.app.inject({
      method: 'POST',
      url: '/api/funding/claim',
      payload: {
        userId,
        asset: 'USDC',
        netFundingUsd: 50,
        depositSignature: 'sig_race_test_001',
        useDevnetDemo: true,
      },
    });

    const sendRes = await ctx.app.inject({
      method: 'POST',
      url: '/api/transfers/send',
      payload: {
        userId,
        merchantName: 'Pending Merchant',
        channel: 'paystack',
        bankCode: '100039',
        accountNumber: '0000000203',
        ngnAmount: 16_000,
        simulatePending: true,
      },
    });
    expect(sendRes.statusCode).toBe(200);
    const nombaTxRef = sendRes.json().transfer.nombaTxRef as string;
    expect(sendRes.json().transfer.status).toBe('TRANSFER_PENDING');

    const [r1, r2, r3] = await Promise.all([
      ctx.ledger.reconcileNombaWebhook({ nombaTxRef, eventType: 'payout_success' }),
      ctx.ledger.reconcileNombaWebhook({ nombaTxRef, eventType: 'payout_success' }),
      ctx.ledger.reconcileNombaWebhook({ nombaTxRef, eventType: 'payout_success' }),
    ]);

    const finalizedFlags = [r1.alreadyFinalized, r2.alreadyFinalized, r3.alreadyFinalized];
    expect(finalizedFlags.filter((f) => !f)).toHaveLength(1);
    expect(r1.transfer.status).toBe('TRANSFER_SUCCESS');
    expect(r1.account.reservedBalanceUsd).toBe(0);
    expect(receiptCalls).toHaveLength(1);
  });

  it('reconciles a pending PAJ transfer directly inside GET /api/transfers/:id when PAJ reports COMPLETED', async () => {
    const config = {
      ...loadConfig(),
      databaseUrl: '',
      neonAuthUrl: '',
      neonAuthJwksUrl: '',
      pajApiKey: 'test_paj_key',
      resendApiKey: '',
      nombaWebhookSecret: '',
      adminApiKey: '',
      sqlitePath: ':memory:',
      solanaNetwork: 'devnet' as const,
      platformFeeBps: 100,
      platformMinFeeUsd: 0.1,
      ngnRateMarkup: 0,
    };

    const db = await openDatabase({ databaseUrl: '', sqlitePath: config.sqlitePath });
    const coingecko = new StubCoinGeckoService(config);
    const sim = new LocalNombaSimulatorAdapter();
    const paj = new PajCashAdapter(db, config);
    const ledger = new LedgerService(db, config, sim);
    const neonAuth = new NeonAuthService(config);
    const app = Fastify({ logger: false });
    registerTransferRoutes(app, { config, coingecko, ledger, nomba: sim, paj, neonAuth });
    closers.push(async () => {
      await app.close();
      await db.close();
    });

    const user = await ledger.signupOrGetUser({
      fullName: 'Poll Sync User',
      email: 'pollsync@spree.ng',
    });
    await ledger.recordConfirmedDeposit({
      userId: user.account.userId,
      asset: 'USDC',
      netFundingUsd: 50,
      platformFeeUsd: 0.5,
      assetPriceUsd: 1,
      depositSignature: 'sig_pollsync_001',
      explorerUrl: 'https://explorer.solana.com/tx/sig_pollsync_001?cluster=devnet',
    });

    vi.spyOn(sim, 'sendBankTransfer').mockResolvedValueOnce({
      status: 'TRANSFER_PENDING',
      nombaOrderId: 'paj_order_sync_001',
      provider: 'paj-production',
      message: 'Transfer queued',
    });

    const created = await ledger.executeBankTransfer({
      userId: user.account.userId,
      merchantName: 'Pending PAJ Shop',
      merchantUrl: 'https://checkout.korapay.com/pending-paj',
      channel: 'korapay',
      bankNameOrCode: '100039',
      accountNumber: '0000000201',
      ngnAmount: 16_000,
      usdAmount: 10,
      ngnPerUsdRate: 1600,
      solPriceAtCheckout: 200,
    });
    expect(created.transfer.status).toBe('TRANSFER_PENDING');
    expect(created.transfer.nombaOrderId).toBe('paj_order_sync_001');

    const spyFetch = vi
      .spyOn(paj, 'fetchOrderStatus')
      .mockResolvedValue({ status: 'COMPLETED', raw: { status: 'COMPLETED' } });

    const polled = await app.inject({
      method: 'GET',
      url: `/api/transfers/${created.transfer.id}`,
    });
    expect(polled.statusCode).toBe(200);
    expect(polled.json().transfer.status).toBe('TRANSFER_SUCCESS');
    expect(spyFetch).toHaveBeenCalledTimes(1);

    // Subsequent poll sees terminal status and skips calling PAJ
    const polledAgain = await app.inject({
      method: 'GET',
      url: `/api/transfers/${created.transfer.id}`,
    });
    expect(polledAgain.json().transfer.status).toBe('TRANSFER_SUCCESS');
    expect(spyFetch).toHaveBeenCalledTimes(1);
  });
});
