import crypto from 'node:crypto';
import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { MIN_TRANSFER_NGN, PaymentChannel } from '@spree/shared';
import { AppConfig } from '../config.js';
import { CoinGeckoService } from '../services/coingecko.js';
import { LedgerService } from '../services/ledger.js';
import { NeonAuthService } from '../services/neonAuth.js';
import { NombaTransferAdapter } from '../services/nomba.js';
import { PajCashAdapter } from '../services/paj.js';
import { requireAuthenticatedUser } from './account.js';

const channelEnum = z.enum([
  'paystack',
  'flutterwave',
  'korapay',
  'monnify',
  'squad',
  'bumpa',
  'selar',
  'restaurant',
  'supermarket',
  'shop',
  'manual',
]);

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function requireAdminKey(
  req: FastifyRequest,
  reply: FastifyReply,
  config: AppConfig
): boolean {
  const expected = config.adminApiKey.trim();
  // Fail-closed in production (mainnet-beta) or whenever ADMIN_API_KEY is configured
  if (!expected) {
    if (config.solanaNetwork === 'mainnet-beta') {
      void reply.code(401).send({ error: 'Admin key required on production' });
      return false;
    }
    return true;
  }
  const headerKey = String(req.headers['x-spree-admin-key'] ?? '').trim();
  const authHeader = String(req.headers.authorization ?? '').trim();
  const bearer = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';
  const supplied = headerKey || bearer;
  if (!supplied || !safeEqual(supplied, expected)) {
    void reply.code(401).send({ error: 'Invalid or missing admin key' });
    return false;
  }
  return true;
}

function verifyNombaWebhookAuth(req: FastifyRequest, config: AppConfig): boolean {
  const secret = config.nombaWebhookSecret.trim();
  if (!secret) {
    return config.solanaNetwork !== 'mainnet-beta';
  }
  const sigHeader = String(
    req.headers['x-nomba-signature'] ??
      req.headers['nomba-signature'] ??
      req.headers['x-webhook-signature'] ??
      ''
  ).trim();
  const authHeader = String(req.headers.authorization ?? '').trim();
  const bearer = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';
  if (bearer && safeEqual(bearer, secret)) return true;
  if (!sigHeader) return false;
  if (safeEqual(sigHeader, secret)) return true;
  const payloadStr = typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {});
  const computedHex = crypto.createHmac('sha256', secret).update(payloadStr).digest('hex');
  const computedB64 = crypto.createHmac('sha256', secret).update(payloadStr).digest('base64');
  return safeEqual(sigHeader.toLowerCase(), computedHex) || safeEqual(sigHeader, computedB64);
}

export function registerTransferRoutes(
  app: FastifyInstance,
  deps: {
    config: AppConfig;
    coingecko: CoinGeckoService;
    ledger: LedgerService;
    nomba: NombaTransferAdapter;
    paj: PajCashAdapter | null;
    neonAuth: NeonAuthService;
  }
) {
  // PAJ Cash Operator Session Setup (admin-only: protected by ADMIN_API_KEY)
  app.get('/api/paj/status', async (req, reply) => {
    if (!requireAdminKey(req, reply, deps.config)) return;
    if (!deps.paj) {
      return reply.send({ configured: false, activeProvider: deps.nomba.providerName });
    }
    return reply.send({
      ...(await deps.paj.getOperatorStatus()),
      activeProvider: deps.nomba.providerName,
    });
  });

  app.post('/api/paj/initiate-otp', async (req, reply) => {
    if (!requireAdminKey(req, reply, deps.config)) return;
    if (!deps.paj) {
      return reply.code(400).send({ error: 'PAJ_API_KEY is not configured in .env' });
    }
    const body = (req.body ?? {}) as { email?: string };
    try {
      const result = await deps.paj.initiateOperatorOtp(body.email);
      return reply.send(result);
    } catch (err) {
      return reply.code(400).send({
        error: err instanceof Error ? err.message : 'Unable to send PAJ operator OTP',
      });
    }
  });

  app.post('/api/paj/verify-otp', async (req, reply) => {
    if (!requireAdminKey(req, reply, deps.config)) return;
    if (!deps.paj) {
      return reply.code(400).send({ error: 'PAJ_API_KEY is not configured in .env' });
    }
    const schema = z.object({
      otp: z.string().min(4).max(12),
      email: z.string().email().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.issues[0]?.message ?? 'Invalid OTP' });
    }
    try {
      const status = await deps.paj.verifyOperatorOtp(parsed.data.otp, parsed.data.email);
      return reply.send({ ok: true, status });
    } catch (err) {
      return reply.code(400).send({
        error: err instanceof Error ? err.message : 'PAJ OTP verification failed',
      });
    }
  });

  // PAJ Cash Offramp Webhook: ALWAYS re-verifies live order status directly from PAJ before reconciling
  app.post('/api/webhooks/paj', async (req, reply) => {
    const body = (req.body ?? {}) as {
      id?: string;
      status?: string;
      transactionType?: string;
      error_message?: string;
    };
    if (!body.id) {
      return reply.code(400).send({ error: 'Missing PAJ order id in webhook payload' });
    }
    if (body.transactionType && body.transactionType !== 'OFF_RAMP') {
      return reply.send({ ignored: true });
    }
    let verifiedStatus: string;
    if (deps.paj) {
      try {
        const live = await deps.paj.fetchOrderStatus(body.id);
        verifiedStatus = (live.status || '').toUpperCase();
      } catch (err) {
        return reply.code(401).send({
          error: err instanceof Error ? err.message : 'Unable to verify PAJ order status',
        });
      }
    } else if (deps.config.solanaNetwork === 'mainnet-beta' || deps.config.adminApiKey) {
      return reply.code(401).send({ error: 'PAJ adapter is not active' });
    } else {
      verifiedStatus = (body.status || '').toUpperCase();
    }

    if (
      verifiedStatus === 'INIT' ||
      verifiedStatus === 'PAID' ||
      verifiedStatus === 'PROCESSING' ||
      verifiedStatus === 'PENDING'
    ) {
      return reply.send({ received: true, status: verifiedStatus, pending: true });
    }
    if (verifiedStatus !== 'COMPLETED' && verifiedStatus !== 'FAILED' && verifiedStatus !== 'ERROR') {
      return reply.code(400).send({ error: `Unsupported PAJ status: ${verifiedStatus}` });
    }

    if (verifiedStatus === 'FAILED' || verifiedStatus === 'ERROR') {
      console.warn(
        `[spree-paj-webhook] PAJ order ${body.id} failed | status=${verifiedStatus} | payload=${JSON.stringify(body).slice(0, 400)}`
      );
    }

    try {
      const result = await deps.ledger.reconcileNombaWebhook({
        nombaTxRef: body.id,
        eventType: verifiedStatus === 'COMPLETED' ? 'payout_success' : 'payout_refund',
        reason:
          verifiedStatus === 'COMPLETED'
            ? undefined
            : body.error_message || 'PAJ Cash offramp failed: USD balance restored automatically',
      });
      return reply.send({ received: true, verified: true, ...result });
    } catch (err) {
      return reply.code(404).send({
        error: err instanceof Error ? err.message : 'PAJ webhook reconciliation failed',
      });
    }
  });

  // Sync a pending PAJ order directly (lets localhost testing reconcile COMPLETED/FAILED without ngrok!)
  app.post('/api/transfers/:id/sync-paj', async (req, reply) => {
    if (!deps.paj) {
      return reply.code(400).send({ error: 'PAJ adapter is not active' });
    }
    const params = z.object({ id: z.string().min(4) }).safeParse(req.params);
    if (!params.success) {
      return reply.code(400).send({ error: 'Invalid transfer id' });
    }
    const transfer = await deps.ledger.getTransferById(params.data.id);
    if (!transfer || !transfer.nombaOrderId) {
      return reply.code(404).send({ error: 'Transfer or PAJ order ID not found' });
    }
    const auth = await requireAuthenticatedUser(
      req,
      reply,
      deps.neonAuth,
      deps.ledger,
      transfer.userId
    );
    if (auth === 'DENIED') return;
    try {
      const { status } = await deps.paj.fetchOrderStatus(transfer.nombaOrderId);
      if (status === 'COMPLETED') {
        const reconciled = await deps.ledger.reconcileNombaWebhook({
          nombaTxRef: transfer.nombaOrderId,
          eventType: 'payout_success',
        });
        return reply.send({ synced: true, pajStatus: status, ...reconciled });
      }
      if (status === 'FAILED' || status === 'ERROR') {
        const reconciled = await deps.ledger.reconcileNombaWebhook({
          nombaTxRef: transfer.nombaOrderId,
          eventType: 'payout_refund',
          reason: 'PAJ status sync reported failed payout: USD balance restored',
        });
        return reply.send({ synced: true, pajStatus: status, ...reconciled });
      }
      return reply.send({ synced: true, pajStatus: status, transfer });
    } catch (err) {
      return reply.code(400).send({
        error: err instanceof Error ? err.message : 'Unable to sync PAJ order status',
      });
    }
  });
  // Fetch a single transfer status (used by extension content script for auto-click confirmation).
  // While pending, ask PAJ directly (throttled) so a slow or missed webhook doesn't delay "Paid".
  const lastPajCheck = new Map<string, number>();
  app.get('/api/transfers/:id', async (req, reply) => {
    const params = z.object({ id: z.string().min(4) }).safeParse(req.params);
    if (!params.success) {
      return reply.code(400).send({ error: 'Invalid transfer id' });
    }
    let transfer = await deps.ledger.getTransferById(params.data.id);
    if (!transfer) {
      return reply.code(404).send({ error: 'Transfer not found' });
    }
    const auth = await requireAuthenticatedUser(
      req,
      reply,
      deps.neonAuth,
      deps.ledger,
      transfer.userId
    );
    if (auth === 'DENIED') return;

    const orderId = transfer.nombaOrderId;
    const now = Date.now();
    if (
      deps.paj &&
      transfer.status === 'TRANSFER_PENDING' &&
      orderId &&
      !orderId.startsWith('nmb_sim_') &&
      now - (lastPajCheck.get(transfer.id) ?? 0) >= 2_000
    ) {
      lastPajCheck.set(transfer.id, now);
      if (lastPajCheck.size > 1_000) {
        for (const [key, ts] of lastPajCheck) {
          if (now - ts > 5 * 60_000) lastPajCheck.delete(key);
        }
      }
      try {
        const { status } = await deps.paj.fetchOrderStatus(orderId);
        if (status === 'COMPLETED' || status === 'FAILED' || status === 'ERROR') {
          const reconciled = await deps.ledger.reconcileNombaWebhook({
            nombaTxRef: orderId,
            eventType: status === 'COMPLETED' ? 'payout_success' : 'payout_refund',
            reason:
              status === 'COMPLETED'
                ? undefined
                : 'PAJ Cash offramp failed: USD balance restored automatically',
          });
          transfer = reconciled.transfer;
        }
      } catch {
        // Fall back to webhook / watcher reconciliation
      }
    }
    return reply.send({ transfer });
  });

  // List all supported Nigerian banks from Nomba / PAJ Cash
  app.get('/api/banks', async (_req, reply) => {
    const banks = await deps.nomba.listBanks();
    return reply.send({ banks, provider: deps.nomba.providerName });
  });

  // Verify any Nigerian 10-digit NUBAN account name via Nomba BEFORE transferring
  app.post('/api/transfers/lookup', async (req, reply) => {
    const schema = z.object({
      accountNumber: z.string().regex(/^\d{10}$/, 'Account number must be 10 digits'),
      bankCode: z.string().min(2).max(64),
      merchantHint: z
        .string()
        .transform((s) => s.trim().slice(0, 120))
        .optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.issues[0]?.message ?? 'Invalid lookup input' });
    }
    try {
      const result = await deps.nomba.lookupBankAccount(parsed.data);
      return reply.send(result);
    } catch (err) {
      return reply.code(400).send({
        error: err instanceof Error ? err.message : 'Account name lookup failed',
      });
    }
  });

  // Execute a Nigerian NIP Bank Transfer via Nomba (works for Paystack/Flutterwave/Korapay OR any shop/restaurant/supermarket)
  app.post('/api/transfers/send', async (req, reply) => {
    const schema = z.object({
      userId: z.string().min(4),
      merchantName: z
        .string()
        .min(1)
        .transform((s) => s.trim().slice(0, 120)),
      merchantUrl: z
        .string()
        .transform((s) => s.trim().slice(0, 500))
        .default('in-person://nigeria'),
      channel: channelEnum.default('manual'),
      bankCode: z.string().min(2).max(64),
      accountNumber: z.string().regex(/^\d{10}$/, 'Account number must be 10 digits'),
      ngnAmount: z.coerce
        .number()
        .min(MIN_TRANSFER_NGN, `Minimum transaction amount is ₦${MIN_TRANSFER_NGN.toLocaleString()}`)
        .max(50_000_000),
      narration: z
        .string()
        .transform((s) => s.trim().slice(0, 140))
        .optional(),
      idempotencyKey: z.string().min(4).max(128).optional(),
      simulatePending: z.boolean().optional().default(false),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.issues[0]?.message ?? 'Invalid transfer payload' });
    }
    const auth = await requireAuthenticatedUser(
      req,
      reply,
      deps.neonAuth,
      deps.ledger,
      parsed.data.userId
    );
    if (auth === 'DENIED') return;

    try {
      const quote = await deps.coingecko.getCheckoutQuote(parsed.data.ngnAmount, 'NGN');
      const result = await deps.ledger.executeBankTransfer({
        userId: parsed.data.userId,
        merchantName: parsed.data.merchantName,
        merchantUrl: parsed.data.merchantUrl,
        channel: parsed.data.channel as PaymentChannel,
        bankNameOrCode: parsed.data.bankCode,
        accountNumber: parsed.data.accountNumber,
        ngnAmount: parsed.data.ngnAmount,
        usdAmount: quote.usdEquivalent,
        feeUsd: quote.feeUsd,
        ngnPerUsdRate: quote.ngnPerUsdRate,
        solPriceAtCheckout: quote.assets.SOL.priceInUsd,
        narration: parsed.data.narration,
        idempotencyKey: parsed.data.idempotencyKey,
        simulatePending: parsed.data.simulatePending,
      });

      return reply.send({
        ...result,
        quote,
      });
    } catch (err) {
      return reply.code(400).send({
        error: err instanceof Error ? err.message : 'Unable to send bank transfer',
      });
    }
  });

  // Nomba Async Payout Webhook Receiver (`payout_success`, `payout_failed`, `payout_refund`)
  app.post('/api/webhooks/nomba', async (req, reply) => {
    if (!verifyNombaWebhookAuth(req, deps.config)) {
      return reply.code(401).send({ error: 'Invalid or missing webhook signature' });
    }
    const body = (req.body ?? {}) as {
      event_type?: string;
      eventType?: string;
      nombaTxRef?: string;
      reason?: string;
      data?: {
        transaction?: {
          merchantTxRef?: string;
          responseMessage?: string;
        };
      };
    };

    const rawEvent = (body.event_type || body.eventType || '').toLowerCase();
    const nombaTxRef = body.nombaTxRef || body.data?.transaction?.merchantTxRef || '';
    const reason = body.reason || body.data?.transaction?.responseMessage;

    if (
      !nombaTxRef ||
      (rawEvent !== 'payout_success' &&
        rawEvent !== 'payout_failed' &&
        rawEvent !== 'payout_refund')
    ) {
      return reply.code(400).send({
        error:
          'Webhook requires eventType (payout_success | payout_failed | payout_refund) and nombaTxRef',
      });
    }

    try {
      const result = await deps.ledger.reconcileNombaWebhook({
        nombaTxRef,
        eventType: rawEvent,
        reason,
      });
      return reply.send({ received: true, ...result });
    } catch (err) {
      return reply.code(404).send({
        error: err instanceof Error ? err.message : 'Webhook reconciliation failed',
      });
    }
  });
}
