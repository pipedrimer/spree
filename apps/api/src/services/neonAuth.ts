import crypto from 'node:crypto';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { AppConfig } from '../config.js';

export interface VerifiedNeonUser {
  authUserId: string;
  email: string;
  name?: string;
}

export interface NeonOtpVerifyResult {
  authUserId: string;
  email: string;
  name: string;
  jwtToken: string;
  sessionCookie: string;
}

/**
 * Server-side bridge & Ed25519 JWKS verifier for Neon Better Auth.
 * - Uses Neon's built-in passwordless Email OTP (`email-otp/send-verification-otp` -> `sign-in/email-otp`)
 * - Exchanges Better Auth sessions for real Ed25519-signed JWTs (`/token`)
 * - Cryptographically verifies every Bearer JWT against `NEON_AUTH_JWKS_URL`
 */
export class NeonAuthService {
  private readonly jwks: ReturnType<typeof createRemoteJWKSet> | null;
  private cachedJwkList: Array<{ kid?: string; [key: string]: unknown }> = [];

  constructor(private readonly config: AppConfig) {
    this.jwks =
      config.neonAuthJwksUrl ? createRemoteJWKSet(new URL(config.neonAuthJwksUrl)) : null;
  }

  get enabled(): boolean {
    return Boolean(this.config.neonAuthUrl && this.jwks);
  }

  get authUrl(): string {
    return this.config.neonAuthUrl;
  }

  private extractCookieHeader(headers: Headers): string {
    const getSetCookie = (headers as unknown as { getSetCookie?: () => string[] }).getSetCookie;
    const rawList =
      typeof getSetCookie === 'function'
        ? getSetCookie.call(headers)
        : headers.get('set-cookie')
          ? [headers.get('set-cookie')!]
          : [];
    return rawList
      .map((entry) => entry.split(';')[0]?.trim())
      .filter(Boolean)
      .join('; ');
  }

  private async exchangeCookieForJwt(sessionCookie: string): Promise<string> {
    if (!sessionCookie) {
      throw new Error('Neon Auth did not return a session cookie.');
    }
    const res = await fetch(`${this.config.neonAuthUrl}/token`, {
      method: 'GET',
      headers: {
        Origin: this.config.neonAuthUrl,
        Cookie: sessionCookie,
      },
      signal: AbortSignal.timeout(10_000),
    });
    const body = (await res.json().catch(() => ({}))) as { token?: string; message?: string };
    if (!res.ok || !body.token) {
      throw new Error(body.message || 'Unable to mint Neon Auth JWT token.');
    }
    return body.token;
  }

  async sendEmailOtp(email: string): Promise<{ sent: boolean; email: string }> {
    if (!this.enabled) {
      throw new Error('Neon Auth is not configured on this server.');
    }
    const cleanEmail = email.trim().toLowerCase();
    const res = await fetch(`${this.config.neonAuthUrl}/email-otp/send-verification-otp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: this.config.neonAuthUrl,
      },
      body: JSON.stringify({ email: cleanEmail, type: 'sign-in' }),
      signal: AbortSignal.timeout(10_000),
    });
    const body = (await res.json().catch(() => ({}))) as { success?: boolean; message?: string };
    if (!res.ok) {
      throw new Error(body.message || 'Could not send verification code.');
    }
    return { sent: true, email: cleanEmail };
  }

  async verifyEmailOtp(email: string, otp: string): Promise<NeonOtpVerifyResult> {
    if (!this.enabled) {
      throw new Error('Neon Auth is not configured on this server.');
    }
    const cleanEmail = email.trim().toLowerCase();
    const res = await fetch(`${this.config.neonAuthUrl}/sign-in/email-otp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: this.config.neonAuthUrl,
      },
      body: JSON.stringify({ email: cleanEmail, otp: otp.trim() }),
      signal: AbortSignal.timeout(10_000),
    });

    const body = (await res.json().catch(() => ({}))) as {
      token?: string;
      user?: { id?: string; email?: string; name?: string };
      message?: string;
    };

    if (!res.ok || !body.user?.id) {
      throw new Error(body.message || 'Invalid or expired verification code.');
    }

    const sessionCookie = this.extractCookieHeader(res.headers);
    const jwtToken = await this.exchangeCookieForJwt(sessionCookie);

    return {
      authUserId: body.user.id,
      email: (body.user.email || cleanEmail).toLowerCase(),
      name: body.user.name || '',
      jwtToken,
      sessionCookie,
    };
  }

  async refreshJwt(sessionCookie: string): Promise<{ jwtToken: string; user: VerifiedNeonUser }> {
    if (!this.enabled) {
      throw new Error('Neon Auth is not configured on this server.');
    }
    const jwtToken = await this.exchangeCookieForJwt(sessionCookie);
    const user = await this.verifyJwt(jwtToken);
    return { jwtToken, user };
  }

  async verifyJwt(jwtToken: string): Promise<VerifiedNeonUser> {
    if (!this.jwks) {
      throw new Error('Neon Auth JWKS verifier is not configured.');
    }
    const { payload } = await jwtVerify(jwtToken, this.jwks);
    const sub = typeof payload.sub === 'string' ? payload.sub : '';
    const email = typeof payload.email === 'string' ? payload.email.toLowerCase() : '';
    const name = typeof payload.name === 'string' ? payload.name : undefined;
    if (!sub || !email) {
      throw new Error('Invalid Neon Auth token claims.');
    }
    return { authUserId: sub, email, name };
  }

  async verifyRequestAuth(headers: {
    authorization?: string;
    'x-spree-session'?: string;
  }): Promise<{ user: VerifiedNeonUser; refreshedToken?: string } | null> {
    if (!this.enabled) return null;

    const authHeader = headers.authorization?.trim() ?? '';
    const bearer = authHeader.toLowerCase().startsWith('bearer ')
      ? authHeader.slice(7).trim()
      : '';

    if (bearer) {
      try {
        const user = await this.verifyJwt(bearer);
        return { user };
      } catch {
        // Fall through to session refresh if JWT just expired
      }
    }

    const sessionCookie = headers['x-spree-session']?.trim() ?? '';
    if (sessionCookie) {
      try {
        const { jwtToken, user } = await this.refreshJwt(sessionCookie);
        return { user, refreshedToken: jwtToken };
      } catch {
        return null;
      }
    }

    return null;
  }

  private async findJwkByKid(kid: string): Promise<{ kid?: string; [key: string]: unknown } | null> {
    const hit = this.cachedJwkList.find((k) => k.kid === kid);
    if (hit) return hit;

    if (!this.config.neonAuthJwksUrl) return null;
    const res = await fetch(this.config.neonAuthJwksUrl, {
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { keys?: Array<{ kid?: string; [key: string]: unknown }> };
    this.cachedJwkList = Array.isArray(data.keys) ? data.keys : [];
    return this.cachedJwkList.find((k) => k.kid === kid) ?? null;
  }

  async verifyWebhookSignature(
    rawBody: string,
    headers: Record<string, string | string[] | undefined>
  ): Promise<boolean> {
    const readHeader = (name: string): string => {
      const val = headers[name] ?? headers[name.toLowerCase()];
      return Array.isArray(val) ? (val[0] ?? '') : (val ?? '');
    };

    const signature = readHeader('neon-better-auth-signature').trim();
    const kid = readHeader('neon-better-auth-signature-kid').trim();
    const timestamp = readHeader('neon-better-auth-timestamp').trim();
    if (!signature || !kid || !timestamp) return false;

    const tsNum = Number.parseInt(timestamp, 10);
    if (!Number.isFinite(tsNum) || Math.abs(Date.now() - tsNum) > 5 * 60_000) {
      return false;
    }

    const parts = signature.split('.');
    if (parts.length !== 3 || parts[1] !== '') return false;
    const [headerB64, , signatureB64] = parts;

    const jwk = await this.findJwkByKid(kid);
    if (!jwk) return false;

    const publicKey = crypto.createPublicKey({
      key: jwk as crypto.JsonWebKey,
      format: 'jwk',
    });

    const payloadB64 = Buffer.from(rawBody, 'utf8').toString('base64url');
    const signaturePayload = `${timestamp}.${payloadB64}`;
    const signaturePayloadB64 = Buffer.from(signaturePayload, 'utf8').toString('base64url');
    const signingInput = `${headerB64}.${signaturePayloadB64}`;

    return crypto.verify(
      null,
      Buffer.from(signingInput),
      publicKey,
      Buffer.from(signatureB64, 'base64url')
    );
  }
}
