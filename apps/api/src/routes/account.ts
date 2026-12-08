import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { LedgerService } from '../services/ledger.js';
import { HeliusWebhookService } from '../services/helius.js';
import { NeonAuthService, VerifiedNeonUser } from '../services/neonAuth.js';
import { BrandedEmailService } from '../services/email.js';

export async function requireAuthenticatedUser(
  req: FastifyRequest,
  reply: FastifyReply,
  neonAuth: NeonAuthService,
  ledger: LedgerService,
  expectedUserId?: string
): Promise<VerifiedNeonUser | null | 'DENIED'> {
  if (!neonAuth.enabled) return null;

  const verified = await neonAuth.verifyRequestAuth({
    authorization: req.headers.authorization,
    'x-spree-session': req.headers['x-spree-session'] as string | undefined,
  });

  if (!verified) {
    reply.code(401).send({ error: 'Please sign in to your Spree account.' });
    return 'DENIED';
  }

  if (verified.refreshedToken) {
    reply.header('X-Spree-Refreshed-Token', verified.refreshedToken);
  }

  if (expectedUserId) {
    const owns = await ledger.assertUserMatchesAuth(expectedUserId, verified.user);
    if (!owns) {
      reply.code(403).send({ error: 'Forbidden: account does not match signed-in session.' });
      return 'DENIED';
    }
  }

  return verified.user;
}

export function registerAccountRoutes(
  app: FastifyInstance,
  deps: {
    ledger: LedgerService;
    neonAuth: NeonAuthService;
    helius?: HeliusWebhookService;
    email?: BrandedEmailService;
  }
) {
  // Neon Better Auth Email Webhook (receives send.otp / send.magic_link with Ed25519 signature)
  app.register(async (webhookApp) => {
    webhookApp.addContentTypeParser(
      'application/json',
      { parseAs: 'string' },
      (_req, body, done) => {
        try {
          const rawBody = typeof body === 'string' ? body : body.toString('utf8');
          done(null, { rawBody, parsed: JSON.parse(rawBody) });
        } catch (err) {
          done(err as Error);
        }
      }
    );

    webhookApp.post('/api/webhooks/neon-auth', async (req, reply) => {
      const envelope = req.body as {
        rawBody?: string;
        parsed?: {
          event_type?: string;
          user?: { email?: string; name?: string };
          event_data?: { otp_code?: string; otp_type?: string; link_url?: string };
        };
      };

      const rawBody = envelope?.rawBody ?? '';
      if (!rawBody) {
        return reply.code(400).send({ error: 'Empty webhook body' });
      }

      const valid = await deps.neonAuth
        .verifyWebhookSignature(rawBody, req.headers)
        .catch(() => false);
      if (!valid) {
        return reply.code(401).send({ error: 'Invalid Neon Auth webhook signature' });
      }

      const payload = envelope.parsed ?? {};
      const recipientEmail = payload.user?.email?.trim();
      const recipientName = payload.user?.name?.trim() || undefined;

      if (!recipientEmail) {
        return reply.code(400).send({ error: 'Missing recipient email' });
      }

      if (!deps.email?.enabled) {
        return reply.code(503).send({ error: 'Branded email sender is not configured' });
      }

      try {
        if (payload.event_type === 'send.otp' && payload.event_data?.otp_code) {
          const sent = await deps.email.sendOtpEmail({
            to: recipientEmail,
            otpCode: payload.event_data.otp_code,
            recipientName,
            otpType: payload.event_data.otp_type,
          });
          console.log(`[spree-email] sent branded OTP to ${recipientEmail} (resend=${sent.id})`);
          return reply.send({ success: true, id: sent.id });
        }

        if (payload.event_type === 'send.magic_link' && payload.event_data?.link_url) {
          const sent = await deps.email.sendMagicLinkEmail({
            to: recipientEmail,
            linkUrl: payload.event_data.link_url,
            recipientName,
          });
          console.log(
            `[spree-email] sent branded magic link to ${recipientEmail} (resend=${sent.id})`
          );
          return reply.send({ success: true, id: sent.id });
        }

        return reply.send({ success: true, ignored: true });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Email delivery failed';
        console.error('[spree-email] send failed:', msg);
        return reply.code(502).send({ error: msg });
      }
    });
  });

  // Step 1: Send 6-digit passwordless verification code via Neon Better Auth
  app.post('/api/auth/otp/send', async (req, reply) => {
    const schema = z.object({
      email: z.string().email('Enter a valid email address'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.issues[0]?.message ?? 'Invalid email' });
    }
    if (!deps.neonAuth.enabled) {
      return reply.code(400).send({ error: 'Neon Auth is not enabled on this server.' });
    }
    try {
      const [result, existingUser] = await Promise.all([
        deps.neonAuth.sendEmailOtp(parsed.data.email),
        deps.ledger.getUserByEmail(parsed.data.email),
      ]);
      return reply.send({
        ...result,
        isExistingUser: Boolean(existingUser),
      });
    } catch (err) {
      return reply.code(400).send({
        error: err instanceof Error ? err.message : 'Unable to send verification code.',
      });
    }
  });

  // Step 2: Verify 6-digit Neon Better Auth OTP, mint Ed25519 JWT, and provision/link Spree wallet
  app.post('/api/auth/otp/verify', async (req, reply) => {
    const schema = z.object({
      email: z.string().email(),
      otp: z.string().min(4).max(12),
      fullName: z.string().max(80).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.issues[0]?.message ?? 'Invalid verification input' });
    }
    if (!deps.neonAuth.enabled) {
      return reply.code(400).send({ error: 'Neon Auth is not enabled on this server.' });
    }
    try {
      const verified = await deps.neonAuth.verifyEmailOtp(parsed.data.email, parsed.data.otp);
      const { account, isNewUser } = await deps.ledger.signupOrGetUser({
        fullName: parsed.data.fullName?.trim() || verified.name || verified.email.split('@')[0],
        email: verified.email,
        authUserId: verified.authUserId,
      });
      if (isNewUser && deps.helius?.enabled) {
        void deps.helius.registerAddress(account.depositWalletAddress);
      }
      return reply.send({
        account,
        isNewUser,
        token: verified.jwtToken,
        sessionCookie: verified.sessionCookie,
      });
    } catch (err) {
      return reply.code(401).send({
        error: err instanceof Error ? err.message : 'Verification failed. Check your code.',
      });
    }
  });

  // Refresh short-lived Ed25519 JWT using Neon Better Auth session token
  app.post('/api/auth/refresh', async (req, reply) => {
    const schema = z.object({ sessionCookie: z.string().min(8) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Missing session token' });
    }
    if (!deps.neonAuth.enabled) {
      return reply.code(400).send({ error: 'Neon Auth is not enabled.' });
    }
    try {
      const refreshed = await deps.neonAuth.refreshJwt(parsed.data.sessionCookie);
      return reply.send({ token: refreshed.jwtToken });
    } catch (err) {
      return reply.code(401).send({
        error: err instanceof Error ? err.message : 'Session expired. Please sign in again.',
      });
    }
  });

  // Legacy/local-dev direct signup (blocked when Neon Better Auth is active unless Bearer JWT provided)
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

    if (deps.neonAuth.enabled) {
      const auth = await requireAuthenticatedUser(req, reply, deps.neonAuth, deps.ledger);
      if (auth === 'DENIED') return;
      if (auth && auth.email.toLowerCase() !== parsed.data.email.trim().toLowerCase()) {
        return reply.code(403).send({ error: 'Email must match your verified Neon Auth session.' });
      }
      const result = await deps.ledger.signupOrGetUser({
        ...parsed.data,
        authUserId: auth?.authUserId,
      });
      return reply.send(result);
    }

    const result = await deps.ledger.signupOrGetUser(parsed.data);
    return reply.send(result);
  });

  app.get('/api/account/:userId', async (req, reply) => {
    const params = z.object({ userId: z.string().min(4) }).safeParse(req.params);
    if (!params.success) {
      return reply.code(400).send({ error: 'Invalid userId' });
    }
    const auth = await requireAuthenticatedUser(
      req,
      reply,
      deps.neonAuth,
      deps.ledger,
      params.data.userId
    );
    if (auth === 'DENIED') return;

    const account = await deps.ledger.getAccountSummary(params.data.userId);
    if (!account) {
      return reply.code(404).send({ error: 'Account not found. Sign in first.' });
    }
    const [fundings, transfers, ledger] = await Promise.all([
      deps.ledger.listFundingHistory(params.data.userId),
      deps.ledger.listTransferHistory(params.data.userId),
      deps.ledger.listLedgerEntries(params.data.userId),
    ]);
    return reply.send({ account, fundings, transfers, ledger });
  });
}
