import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { MIN_TRANSFER_NGN, PaymentChannel } from '@spree/shared';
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
  'restaurant',
  'supermarket',
  'shop',
  'manual',
]);

export function registerTransferRoutes(
  app: FastifyInstance,
  deps: {
    coingecko: CoinGeckoService;
    ledger: LedgerService;
    nomba: NombaTransferAdapter;
    paj: PajCashAdapter | null;
    neonAuth: NeonAuthService;
  }
) {
  // PAJ Cash Operator Session Setup (verify 1 email OTP once so shoppers see 0 OTPs)
  app.get('/api/paj/status', async (_req, reply) => {
    if (!deps.paj) {
      return reply.send({ configured: false, activeProvider: deps.nomba.providerName });
    }
    return reply.send({
      ...(await deps.paj.getOperatorStatus()),
      activeProvider: deps.nomba.providerName,
    });
  });

  app.post('/api/paj/initiate-otp', async (req, reply) => {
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

  // PAJ Cash Offramp Webhook (`INIT` | `PAID` | `COMPLETED` | `FAILED`)
  app.post('/api/webhooks/paj', async (req, reply) => {
    const body = (req.body ?? {}) as {
      id?: string;
      status?: string;
      transactionType?: string;
      error_message?: string;
    };
    const status = (body.status || '').toUpperCase();
    if (!body.id) {
      return reply.code(400).send({ error: 'Missing PAJ order id in webhook payload' });
    }
    if (body.transactionType && body.transactionType !== 'OFF_RAMP') {
      return reply.send({ ignored: true });
    }
    if (status === 'INIT' || status === 'PAID' || status === 'PROCESSING') {
      return reply.send({ received: true, status, pending: true });
    }
    if (status !== 'COMPLETED' && status !== 'FAILED' && status !== 'ERROR') {
      return reply.code(400).send({ error: `Unsupported PAJ webhook status: ${body.status}` });
    }

    try {
      const result = await deps.ledger.reconcileNombaWebhook({
        nombaTxRef: body.id,
        eventType: status === 'COMPLETED' ? 'payout_success' : 'payout_refund',
        reason:
          status === 'COMPLETED'
            ? undefined
            : body.error_message || 'PAJ Cash offramp failed: USD balance restored automatically',
      });
      return reply.send({ received: true, ...result });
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
  // Fetch a single transfer status (used by extension content script for auto-click confirmation)
  app.get('/api/transfers/:id', async (req, reply) => {
    const params = z.object({ id: z.string().min(4) }).safeParse(req.params);
    if (!params.success) {
      return reply.code(400).send({ error: 'Invalid transfer id' });
    }
    const transfer = await deps.ledger.getTransferById(params.data.id);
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
      merchantHint: z.string().max(120).optional(),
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
      merchantName: z.string().min(1).max(120),
      merchantUrl: z.string().max(300).default('in-person://nigeria'),
      channel: channelEnum.default('manual'),
      bankCode: z.string().min(2).max(64),
      accountNumber: z.string().regex(/^\d{10}$/, 'Account number must be 10 digits'),
      ngnAmount: z.coerce
        .number()
        .min(MIN_TRANSFER_NGN, `Minimum transaction amount is ₦${MIN_TRANSFER_NGN.toLocaleString()}`)
        .max(50_000_000),
      narration: z.string().max(140).optional(),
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
