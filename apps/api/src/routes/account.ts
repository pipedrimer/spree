import crypto from 'node:crypto';
import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { UserAccountSummary } from '@spree/shared';
import { LedgerService } from '../services/ledger.js';
import { HeliusWebhookService } from '../services/helius.js';
import { NeonAuthService, VerifiedNeonUser } from '../services/neonAuth.js';

interface PendingGoogleHandoff {
  status: 'pending' | 'ready' | 'error';
  createdAt: number;
  account?: UserAccountSummary;
  token?: string;
  error?: string;
}

const googleHandoffs = new Map<string, PendingGoogleHandoff>();

function pruneGoogleHandoffs() {
  const cutoff = Date.now() - 5 * 60_000;
  for (const [k, v] of googleHandoffs.entries()) {
    if (v.createdAt < cutoff) googleHandoffs.delete(k);
  }
}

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
  deps: { ledger: LedgerService; neonAuth: NeonAuthService; helius?: HeliusWebhookService }
) {
  // Google OAuth Step 1 (Browser Tab/Popup): Launches Neon Better Auth Google Sign-In
  app.get('/api/auth/google/start', async (req, reply) => {
    const query = req.query as { state?: string };
    const state = (query.state || crypto.randomBytes(12).toString('hex')).replace(/[^a-zA-Z0-9_-]/g, '');
    pruneGoogleHandoffs();
    googleHandoffs.set(state, { status: 'pending', createdAt: Date.now() });

    const neonAuthUrl = deps.neonAuth.authUrl;
    if (!deps.neonAuth.enabled || !neonAuthUrl) {
      return reply
        .code(400)
        .type('text/html')
        .send('<html><body style="background:#09090B;color:#fff;font-family:sans-serif;padding:40px">Neon Auth is not enabled.</body></html>');
    }

    const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>SPREE — Continue with Google</title>
  <style>
    body { margin:0; min-height:100vh; display:flex; align-items:center; justify-content:center; background:#09090B; color:#fff; font-family:system-ui,-apple-system,sans-serif; }
    .card { width:340px; padding:28px; border-radius:24px; background:#121216; border:1px solid rgba(255,255,255,0.1); text-align:center; }
    .mark { width:44px; height:44px; margin:0 auto 14px; }
    h1 { font-size:18px; margin:0 0 8px; }
    p { font-size:13px; color:#A1A1AA; margin:0; line-height:1.5; }
    .err { margin-top:14px; padding:10px 12px; border-radius:12px; background:rgba(239,68,68,0.14); color:#FECACA; font-size:12px; display:none; }
  </style>
</head>
<body>
  <div class="card">
    <svg class="mark" viewBox="12 10 40 44" fill="none">
      <path d="M16 26L38 14L48 26L26 38L16 26Z" fill="#B8FF57" />
      <path d="M16 38L38 26L48 38L26 50L16 38Z" fill="#FFFFFF" />
    </svg>
    <h1>Connecting to Google...</h1>
    <p id="msg">Redirecting you securely via SPREE Auth.</p>
    <div id="err" class="err"></div>
  </div>
  <script>
    (async () => {
      try {
        const callbackURL = window.location.origin + '/api/auth/google/callback?state=' + encodeURIComponent(${JSON.stringify(state)});
        const res = await fetch(${JSON.stringify(neonAuthUrl)} + '/sign-in/social', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ provider: 'google', callbackURL, disableRedirect: true }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.url) {
          throw new Error(data.message || 'Could not start Google sign-in.');
        }
        window.location.href = data.url;
      } catch (e) {
        const err = document.getElementById('err');
        err.textContent = e && e.message ? e.message : 'Unable to start Google sign-in.';
        err.style.display = 'block';
      }
    })();
  </script>
</body>
</html>`;
    return reply.type('text/html').send(html);
  });

  // Google OAuth Step 2 (Browser Callback): Exchanges Neon session for Ed25519 JWT and hands off to SPREE
  app.get('/api/auth/google/callback', async (req, reply) => {
    const query = req.query as { state?: string; neon_auth_session_verifier?: string };
    const state = (query.state || '').replace(/[^a-zA-Z0-9_-]/g, '');
    const verifier = query.neon_auth_session_verifier || '';
    const neonAuthUrl = deps.neonAuth.authUrl;

    const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>SPREE — Signed In</title>
  <style>
    body { margin:0; min-height:100vh; display:flex; align-items:center; justify-content:center; background:#09090B; color:#fff; font-family:system-ui,-apple-system,sans-serif; }
    .card { width:360px; padding:28px; border-radius:24px; background:#121216; border:1px solid rgba(184,255,87,0.3); text-align:center; }
    .mark { width:44px; height:44px; margin:0 auto 14px; }
    h1 { font-size:18px; margin:0 0 8px; }
    p { font-size:13px; color:#A1A1AA; margin:0; line-height:1.5; }
    .ok { color:#B8FF57; }
    .err { margin-top:14px; padding:10px 12px; border-radius:12px; background:rgba(239,68,68,0.14); color:#FECACA; font-size:12px; display:none; }
  </style>
</head>
<body>
  <div class="card">
    <svg class="mark" viewBox="12 10 40 44" fill="none">
      <path d="M16 26L38 14L48 26L26 38L16 26Z" fill="#B8FF57" />
      <path d="M16 38L38 26L48 38L26 50L16 38Z" fill="#FFFFFF" />
    </svg>
    <h1 id="title">Finishing sign-in...</h1>
    <p id="msg">Securing your SPREE wallet session.</p>
    <div id="err" class="err"></div>
  </div>
  <script>
    (async () => {
      try {
        const authBase = ${JSON.stringify(neonAuthUrl)};
        const state = ${JSON.stringify(state)};
        const verifier = ${JSON.stringify(verifier)};

        const sessionUrl = verifier
          ? authBase + '/get-session?neon_auth_session_verifier=' + encodeURIComponent(verifier)
          : authBase + '/get-session';
        const sessRes = await fetch(sessionUrl, { method: 'GET', credentials: 'include' });
        let jwt = sessRes.headers.get('set-auth-jwt') || '';

        if (!jwt) {
          const tokRes = await fetch(authBase + '/token', { method: 'GET', credentials: 'include' });
          const tokData = await tokRes.json().catch(() => ({}));
          if (!tokRes.ok || !tokData.token) {
            throw new Error(tokData.message || 'Could not retrieve Neon Auth token. Please allow cookies or try Email OTP.');
          }
          jwt = tokData.token;
        }

        const completeRes = await fetch(window.location.origin + '/api/auth/google/complete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ state, token: jwt }),
        });
        const completeData = await completeRes.json().catch(() => ({}));
        if (!completeRes.ok) {
          throw new Error(completeData.error || 'Could not complete SPREE sign-in.');
        }

        document.getElementById('title').textContent = 'Signed in to SPREE!';
        document.getElementById('title').className = 'ok';
        document.getElementById('msg').textContent = 'Your wallet is ready. You can close this tab and click the SPREE icon.';

        if (window.opener && !window.opener.closed) {
          window.opener.postMessage({ type: 'SPREE_GOOGLE_AUTH_DONE', state, ...completeData }, '*');
        }
        setTimeout(() => { window.close(); }, 1100);
      } catch (e) {
        const err = document.getElementById('err');
        err.textContent = e && e.message ? e.message : 'Google sign-in failed.';
        err.style.display = 'block';
        document.getElementById('title').textContent = 'Sign-in paused';
      }
    })();
  </script>
</body>
</html>`;
    return reply.type('text/html').send(html);
  });

  // Google OAuth Step 3: Cryptographically verifies Neon Ed25519 JWT and provisions/links SPREE wallet
  app.post('/api/auth/google/complete', async (req, reply) => {
    const schema = z.object({
      state: z.string().min(4).max(128),
      token: z.string().min(20),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Missing Google sign-in token or state.' });
    }
    try {
      const verified = await deps.neonAuth.verifyJwt(parsed.data.token);
      const { account, isNewUser } = await deps.ledger.signupOrGetUser({
        fullName: verified.name || verified.email.split('@')[0],
        email: verified.email,
        authUserId: verified.authUserId,
      });
      if (isNewUser && deps.helius?.enabled) {
        void deps.helius.registerAddress(account.depositWalletAddress);
      }

      googleHandoffs.set(parsed.data.state, {
        status: 'ready',
        createdAt: Date.now(),
        account,
        token: parsed.data.token,
      });

      return reply.send({ account, isNewUser, token: parsed.data.token });
    } catch (err) {
      googleHandoffs.set(parsed.data.state, {
        status: 'error',
        createdAt: Date.now(),
        error: err instanceof Error ? err.message : 'Invalid Google session token.',
      });
      return reply.code(401).send({
        error: err instanceof Error ? err.message : 'Invalid Google session token.',
      });
    }
  });

  // Google OAuth Step 4: Extension background worker / Web App polls to receive verified session once ready
  app.get('/api/auth/google/poll', async (req, reply) => {
    const query = req.query as { state?: string };
    const state = (query.state || '').trim();
    const entry = state ? googleHandoffs.get(state) : undefined;
    if (!entry) {
      return reply.send({ status: 'pending' });
    }
    if (entry.status === 'ready') {
      googleHandoffs.delete(state);
      return reply.send({ status: 'ready', account: entry.account, token: entry.token });
    }
    if (entry.status === 'error') {
      googleHandoffs.delete(state);
      return reply.code(401).send({ status: 'error', error: entry.error });
    }
    return reply.send({ status: 'pending' });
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
      const result = await deps.neonAuth.sendEmailOtp(parsed.data.email);
      return reply.send(result);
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
