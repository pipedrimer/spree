import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { LedgerService } from '../services/ledger.js';

export function registerAccountRoutes(
  app: FastifyInstance,
  deps: { ledger: LedgerService }
) {
  // Frictionless signup: Name + Email only -> auto-generates a personal Solana deposit wallet
  app.post('/api/auth/signup', async (req, reply) => {
    const schema = z.object({
      fullName: z.string().min(2).max(80),
      email: z.string().email(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: parsed.error.issues[0]?.message ?? 'Please enter a valid full name and email',
      });
    }
    const result = await deps.ledger.signupOrGetUser(parsed.data);
    return reply.send(result);
  });

  app.get('/api/account/:userId', async (req, reply) => {
    const params = z.object({ userId: z.string().min(4) }).safeParse(req.params);
    if (!params.success) {
      return reply.code(400).send({ error: 'Invalid userId' });
    }
    const account = await deps.ledger.getAccountSummary(params.data.userId);
    if (!account) {
      return reply.code(404).send({ error: 'Account not found. Sign up with name and email first.' });
    }
    const [fundings, transfers, ledger] = await Promise.all([
      deps.ledger.listFundingHistory(params.data.userId),
      deps.ledger.listTransferHistory(params.data.userId),
      deps.ledger.listLedgerEntries(params.data.userId),
    ]);
    return reply.send({ account, fundings, transfers, ledger });
  });
}
