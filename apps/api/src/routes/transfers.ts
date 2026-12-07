import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { PaymentChannel } from '@spree/shared';
import { CoinGeckoService } from '../services/coingecko.js';
import { LedgerService } from '../services/ledger.js';
import { NombaTransferAdapter } from '../services/nomba.js';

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
  }
) {
  // List all supported Nigerian banks from Nomba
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
      ngnAmount: z.coerce.number().positive().max(50_000_000),
      narration: z.string().max(140).optional(),
      idempotencyKey: z.string().min(4).max(128).optional(),
      simulatePending: z.boolean().optional().default(false),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.issues[0]?.message ?? 'Invalid transfer payload' });
    }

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
      const result = deps.ledger.reconcileNombaWebhook({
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
