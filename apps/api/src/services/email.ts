import { AppConfig } from '../config.js';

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
        ? 'Use this 6-digit code to reset your SPREE access.'
        : 'Enter this 6-digit code in the SPREE extension to sign in.';

    return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Your SPREE sign-in code</title>
  </head>
  <body style="margin:0;padding:0;background-color:#09090B;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#FFFFFF;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#09090B;padding:36px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:480px;background-color:#111115;border:1px solid #27272A;border-radius:24px;overflow:hidden;">
            <!-- Top Electric Lime accent strip -->
            <tr>
              <td style="height:5px;background-color:#B8FF57;font-size:0;line-height:0;">&nbsp;</td>
            </tr>
            <!-- Brand Header -->
            <tr>
              <td style="padding:28px 32px 12px 32px;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                  <tr>
                    <td align="left" valign="middle">
                      <span style="display:inline-block;font-size:20px;font-weight:900;letter-spacing:0.12em;color:#FFFFFF;">
                        <span style="color:#B8FF57;">SP</span>REE
                      </span>
                    </td>
                    <td align="right" valign="middle">
                      <span style="display:inline-block;padding:4px 10px;border-radius:999px;background-color:#1B2610;border:1px solid #4D7C0F;color:#B8FF57;font-size:10px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;">
                        Sign-In Code
                      </span>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <!-- Body Copy -->
            <tr>
              <td style="padding:8px 32px 20px 32px;">
                <p style="margin:0 0 8px 0;font-size:15px;font-weight:600;color:#F4F4F5;">${greeting}</p>
                <p style="margin:0;font-size:14px;line-height:1.6;color:#A1A1AA;">${actionLine}</p>
              </td>
            </tr>
            <!-- Giant OTP Code Box -->
            <tr>
              <td style="padding:0 32px 24px 32px;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#09090B;border:2px solid #B8FF57;border-radius:18px;">
                  <tr>
                    <td align="center" style="padding:22px 16px;">
                      <div style="font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:36px;font-weight:800;letter-spacing:0.32em;color:#B8FF57;padding-left:0.32em;">
                        ${code}
                      </div>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <!-- Expiry & Safety Note -->
            <tr>
              <td style="padding:0 32px 28px 32px;">
                <p style="margin:0;font-size:12px;line-height:1.6;color:#71717A;">
                  This code expires shortly and can only be used once. If you did not request this sign-in, you can safely ignore this email.
                </p>
              </td>
            </tr>
            <!-- Footer -->
            <tr>
              <td style="padding:16px 32px;background-color:#0B0B0E;border-top:1px solid #1E1E24;">
                <p style="margin:0;font-size:11px;color:#71717A;">
                  <strong style="color:#E4E4E7;">SPREE</strong> &middot; Shop with crypto on your favorite platforms.
                </p>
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
    <title>Sign in to SPREE</title>
  </head>
  <body style="margin:0;padding:0;background-color:#09090B;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#FFFFFF;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#09090B;padding:36px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:480px;background-color:#111115;border:1px solid #27272A;border-radius:24px;overflow:hidden;">
            <tr>
              <td style="height:5px;background-color:#B8FF57;font-size:0;line-height:0;">&nbsp;</td>
            </tr>
            <tr>
              <td style="padding:28px 32px 16px 32px;">
                <span style="font-size:20px;font-weight:900;letter-spacing:0.12em;color:#FFFFFF;"><span style="color:#B8FF57;">SP</span>REE</span>
              </td>
            </tr>
            <tr>
              <td style="padding:4px 32px 24px 32px;">
                <p style="margin:0 0 8px 0;font-size:15px;font-weight:600;color:#F4F4F5;">${greeting}</p>
                <p style="margin:0 0 22px 0;font-size:14px;line-height:1.6;color:#A1A1AA;">Click the button below to continue signing in to SPREE.</p>
                <a href="${safeUrl}" style="display:inline-block;padding:14px 26px;border-radius:14px;background-color:#B8FF57;color:#09090B;font-size:14px;font-weight:800;text-decoration:none;">Continue to SPREE</a>
              </td>
            </tr>
            <tr>
              <td style="padding:16px 32px;background-color:#0B0B0E;border-top:1px solid #1E1E24;">
                <p style="margin:0;font-size:11px;color:#71717A;"><strong style="color:#E4E4E7;">SPREE</strong> &middot; Shop with crypto on your favorite platforms.</p>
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
        text: `Your SPREE sign-in code is: ${params.otpCode.trim()}\n\nEnter this 6-digit code in the SPREE extension to continue. If you did not request this, ignore this email.`,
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
