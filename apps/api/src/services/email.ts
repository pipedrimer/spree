import { AppConfig } from '../config.js';

const BRAND_LOCKUP_URL =
  'https://spree-api-production.up.railway.app/brand/spree-email-lockup.png';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export class BrandedEmailService {
  constructor(private readonly config: AppConfig) {}

  get enabled(): boolean {
    return Boolean(this.config.resendApiKey);
  }

  private renderOtpHtml(params: { otpCode: string; recipientName?: string; otpType?: string }): string {
    const code = escapeHtml(params.otpCode.trim());
    const greeting = params.recipientName
      ? `Hi ${escapeHtml(params.recipientName)},`
      : 'Hi there,';
    const actionLine =
      params.otpType === 'forget-password'
        ? 'Enter this 6-digit code in SPREE to reset your access.'
        : 'Enter this 6-digit code in SPREE to sign in.';

    return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="color-scheme" content="dark" />
    <meta name="supported-color-schemes" content="dark" />
    <title>Your SPREE sign-in code</title>
  </head>
  <body style="margin:0;padding:0;background-color:#070709;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#FFFFFF;">
    <!-- Invisible inbox preview text -->
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">
      ${code} is your one-time SPREE sign-in code.
    </div>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#070709;padding:40px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:500px;background-color:#111115;border:1px solid #26262C;border-radius:26px;overflow:hidden;">
            <!-- Electric Lime top accent bar -->
            <tr>
              <td style="height:5px;background-color:#B8FF57;font-size:0;line-height:0;">&nbsp;</td>
            </tr>

            <!-- Brand Header with Retina Folded Note + Diagonal Split SPREE Lockup -->
            <tr>
              <td style="padding:28px 32px 20px 32px;border-bottom:1px solid #1D1D23;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                  <tr>
                    <td align="left" valign="middle">
                      <img
                        src="${BRAND_LOCKUP_URL}"
                        alt="SPREE"
                        width="154"
                        height="38"
                        style="display:block;border:0;outline:none;text-decoration:none;height:38px;width:154px;"
                      />
                    </td>
                    <td align="right" valign="middle">
                      <span style="display:inline-block;padding:6px 12px;border-radius:999px;background-color:#19240E;border:1px solid #4A7214;color:#B8FF57;font-size:10px;font-weight:800;letter-spacing:0.1em;text-transform:uppercase;">
                        Sign-In Code
                      </span>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>

            <!-- Editorial Headline + Copy -->
            <tr>
              <td style="padding:28px 32px 18px 32px;">
                <p style="margin:0 0 8px 0;font-size:13px;font-weight:600;color:#A1A1AA;">${greeting}</p>
                <h1 style="margin:0 0 10px 0;font-size:24px;line-height:1.2;font-weight:800;letter-spacing:-0.02em;color:#FFFFFF;">
                  Your sign-in code is ready.
                </h1>
                <p style="margin:0;font-size:15px;line-height:1.6;color:#D4D4D8;">
                  ${actionLine}
                </p>
              </td>
            </tr>

            <!-- Sculpted Obsidian & Electric Lime OTP Vault -->
            <tr>
              <td style="padding:6px 32px 24px 32px;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#09090B;border:2px solid #B8FF57;border-radius:20px;">
                  <tr>
                    <td align="center" style="padding:24px 20px 18px 20px;">
                      <div style="font-size:10px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:#71717A;margin-bottom:10px;">
                        One-Time Verification Code
                      </div>
                      <div style="font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:40px;line-height:1.1;font-weight:800;letter-spacing:0.28em;color:#B8FF57;padding-left:0.28em;">
                        ${code}
                      </div>
                      <div style="font-size:11px;color:#71717A;margin-top:12px;">
                        Double-click or tap the code above to copy
                      </div>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>

            <!-- Subtle Security Card -->
            <tr>
              <td style="padding:0 32px 28px 32px;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#16161C;border:1px solid #24242C;border-radius:14px;">
                  <tr>
                    <td style="padding:14px 16px;">
                      <p style="margin:0;font-size:12px;line-height:1.6;color:#A1A1AA;">
                        This code expires shortly and can only be used once. Never share it with anyone. If you did not request this sign-in, you can safely ignore this email.
                      </p>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>

            <!-- Branded Footer -->
            <tr>
              <td style="padding:18px 32px;background-color:#0B0B0E;border-top:1px solid #1D1D23;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                  <tr>
                    <td align="left" valign="middle">
                      <p style="margin:0;font-size:11.5px;line-height:1.5;color:#71717A;">
                        <strong style="color:#E4E4E7;">SPREE</strong> &middot; Shop with crypto on your favorite platforms.
                      </p>
                    </td>
                    <td align="right" valign="middle">
                      <a href="https://spendingspree.xyz" style="font-size:11.5px;font-weight:700;color:#B8FF57;text-decoration:none;">
                        spendingspree.xyz
                      </a>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
  }

  private renderMagicLinkHtml(params: { linkUrl: string; recipientName?: string }): string {
    const safeUrl = escapeHtml(params.linkUrl);
    const greeting = params.recipientName
      ? `Hi ${escapeHtml(params.recipientName)},`
      : 'Hi there,';

    return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="color-scheme" content="dark" />
    <meta name="supported-color-schemes" content="dark" />
    <title>Sign in to SPREE</title>
  </head>
  <body style="margin:0;padding:0;background-color:#070709;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#FFFFFF;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#070709;padding:40px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:500px;background-color:#111115;border:1px solid #26262C;border-radius:26px;overflow:hidden;">
            <tr>
              <td style="height:5px;background-color:#B8FF57;font-size:0;line-height:0;">&nbsp;</td>
            </tr>
            <tr>
              <td style="padding:28px 32px 20px 32px;border-bottom:1px solid #1D1D23;">
                <img
                  src="${BRAND_LOCKUP_URL}"
                  alt="SPREE"
                  width="154"
                  height="38"
                  style="display:block;border:0;outline:none;text-decoration:none;height:38px;width:154px;"
                />
              </td>
            </tr>
            <tr>
              <td style="padding:26px 32px 28px 32px;">
                <p style="margin:0 0 8px 0;font-size:13px;font-weight:600;color:#A1A1AA;">${greeting}</p>
                <p style="margin:0 0 22px 0;font-size:15px;line-height:1.6;color:#D4D4D8;">Click the button below to continue signing in to SPREE.</p>
                <a href="${safeUrl}" style="display:inline-block;padding:14px 28px;border-radius:14px;background-color:#B8FF57;color:#09090B;font-size:14px;font-weight:800;text-decoration:none;">Continue to SPREE</a>
              </td>
            </tr>
            <tr>
              <td style="padding:18px 32px;background-color:#0B0B0E;border-top:1px solid #1D1D23;">
                <p style="margin:0;font-size:11.5px;color:#71717A;"><strong style="color:#E4E4E7;">SPREE</strong> &middot; Shop with crypto on your favorite platforms.</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
  }

  async sendOtpEmail(params: {
    to: string;
    otpCode: string;
    recipientName?: string;
    otpType?: string;
  }): Promise<{ id: string }> {
    if (!this.config.resendApiKey) {
      throw new Error('RESEND_API_KEY is not configured');
    }

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.config.resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: this.config.resendFromEmail,
        to: [params.to],
        subject: `${params.otpCode.trim()} is your SPREE sign-in code`,
        html: this.renderOtpHtml(params),
        text: `Your SPREE sign-in code is: ${params.otpCode.trim()}\n\nEnter this 6-digit code in SPREE to sign in. If you did not request this, ignore this email.`,
      }),
      signal: AbortSignal.timeout(8_000),
    });

    const data = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!res.ok || !data.id) {
      throw new Error(data.message || `Resend failed with HTTP ${res.status}`);
    }
    return { id: data.id };
  }

  async sendMagicLinkEmail(params: {
    to: string;
    linkUrl: string;
    recipientName?: string;
  }): Promise<{ id: string }> {
    if (!this.config.resendApiKey) {
      throw new Error('RESEND_API_KEY is not configured');
    }

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.config.resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: this.config.resendFromEmail,
        to: [params.to],
        subject: 'Sign in to SPREE',
        html: this.renderMagicLinkHtml(params),
        text: `Sign in to SPREE: ${params.linkUrl}`,
      }),
      signal: AbortSignal.timeout(8_000),
    });

    const data = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!res.ok || !data.id) {
      throw new Error(data.message || `Resend failed with HTTP ${res.status}`);
    }
    return { id: data.id };
  }
}
