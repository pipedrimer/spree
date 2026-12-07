import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { SUPPORTED_FIATS, SupportedFiat } from '@spree/shared';
import { CoinGeckoService } from '../services/coingecko.js';
import { LedgerService } from '../services/ledger.js';
import { NeonAuthService } from '../services/neonAuth.js';
import { requireAuthenticatedUser } from './account.js';

const fiatEnum = z.enum(SUPPORTED_FIATS as unknown as [SupportedFiat, ...SupportedFiat[]]);

export function registerMarketRoutes(
  app: FastifyInstance,
  deps: { coingecko: CoinGeckoService; ledger: LedgerService; neonAuth: NeonAuthService }
) {
  app.get('/api/market/quote', async (req, reply) => {
    const schema = z.object({
      amount: z.coerce.number().positive().max(100_000_000),
      currency: fiatEnum.default('NGN'),
    });
    const parsed = schema.safeParse(req.query);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.issues[0]?.message ?? 'Invalid quote query' });
    }
    const quote = await deps.coingecko.getCheckoutQuote(parsed.data.amount, parsed.data.currency);
    return reply.send(quote);
  });

  app.get('/api/market/health-guard', async (_req, reply) => {
    const guard = await deps.coingecko.getFundingHealthGuard();
    return reply.send(guard);
  });

  app.get('/api/market/wallet-scan/:walletAddress', async (req, reply) => {
    const params = z.object({ walletAddress: z.string().min(20).max(64) }).safeParse(req.params);
    const query = z.object({ currency: fiatEnum.default('NGN') }).safeParse(req.query);
    if (!params.success || !query.success) {
      return reply.code(400).send({ error: 'Invalid wallet address or currency' });
    }
    const scan = await deps.coingecko.scanWalletSpendingPower(
      params.data.walletAddress,
      query.data.currency
    );
    return reply.send(scan);
  });

  app.get('/api/market/sparkline/sol', async (_req, reply) => {
    const data = await deps.coingecko.getSolSparkline();
    return reply.send(data);
  });

  app.get('/api/market/receipt-then-vs-now/:transferId', async (req, reply) => {
    const params = z.object({ transferId: z.string().min(4) }).safeParse(req.params);
    if (!params.success) {
      return reply.code(400).send({ error: 'Invalid transferId' });
    }
    const transfer = await deps.ledger.getTransferById(params.data.transferId);
    if (!transfer) {
      return reply.code(404).send({ error: 'Transfer receipt not found' });
    }
    const auth = await requireAuthenticatedUser(
      req,
      reply,
      deps.neonAuth,
      deps.ledger,
      transfer.userId
    );
    if (auth === 'DENIED') return;
    const receipt = await deps.coingecko.getThenVsNowReceipt(transfer);
    return reply.send(receipt);
  });
}
