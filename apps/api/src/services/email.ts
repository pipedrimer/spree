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

  private async sendResend(payload: {
    to: string;
    subject: string;
    html: string;
    text: string;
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
        to: [payload.to],
        subject: payload.subject,
        html: payload.html,
        text: payload.text,
      }),
      signal: AbortSignal.timeout(8_000),
    });

    const data = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!res.ok || !data.id) {
      throw new Error(data.message || `Resend failed with HTTP ${res.status}`);
    }
    return { id: data.id };
  }

  private formatEmailTime(iso?: string): string {
    const d = iso ? new Date(iso) : new Date();
    if (Number.isNaN(d.getTime())) return new Date().toUTCString();
    return d.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZone: 'Africa/Lagos',
    }) + ' WAT';
  }

  private renderReceiptHtml(params: {
    previewText: string;
    badgeLabel: string;
    badgeBg: string;
    badgeBorder: string;
    badgeColor: string;
    accentColor: string;
    recipientName?: string;
    headline: string;
    subline: string;
    heroLabel: string;
    heroAmount: string;
    heroSub?: string;
    rows: Array<{ label: string; value: string }>;
    cta?: { label: string; url: string };
    note?: string;
  }): string {
    const greeting = params.recipientName
      ? `Hi ${escapeHtml(params.recipientName)},`
      : 'Hi there,';

    const rowsHtml = params.rows
      .map(
        (r, i) => `
                  <tr>
                    <td style="padding:11px 0;${i > 0 ? 'border-top:1px solid #1E1E24;' : ''}font-size:12.5px;color:#A1A1AA;">
                      ${escapeHtml(r.label)}
                    </td>
                    <td align="right" style="padding:11px 0;${i > 0 ? 'border-top:1px solid #1E1E24;' : ''}font-size:12.5px;font-weight:700;color:#F4F4F5;">
                      ${escapeHtml(r.value)}
                    </td>
                  </tr>`
      )
      .join('');

    const ctaHtml = params.cta
      ? `
            <tr>
              <td align="center" style="padding:4px 32px 24px 32px;">
                <a href="${escapeHtml(params.cta.url)}" style="display:inline-block;padding:12px 24px;border-radius:14px;background-color:#B8FF57;color:#09090B;font-size:13px;font-weight:800;text-decoration:none;">
                  ${escapeHtml(params.cta.label)}
                </a>
              </td>
            </tr>`
      : '';

    const noteHtml = params.note
      ? `
            <tr>
              <td style="padding:0 32px 26px 32px;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#16161C;border:1px solid #24242C;border-radius:14px;">
                  <tr>
                    <td style="padding:13px 16px;">
                      <p style="margin:0;font-size:12px;line-height:1.6;color:#A1A1AA;">
                        ${escapeHtml(params.note)}
                      </p>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>`
      : '';

    return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="color-scheme" content="dark" />
    <meta name="supported-color-schemes" content="dark" />
    <title>${escapeHtml(params.headline)}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#070709;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#FFFFFF;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">
      ${escapeHtml(params.previewText)}
    </div>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#070709;padding:36px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:520px;background-color:#111115;border:1px solid #26262C;border-radius:26px;overflow:hidden;">
            <tr>
              <td style="height:5px;background-color:${params.accentColor};font-size:0;line-height:0;">&nbsp;</td>
            </tr>

            <tr>
              <td style="padding:26px 32px 18px 32px;border-bottom:1px solid #1D1D23;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                  <tr>
                    <td align="left" valign="middle">
                      <img
                        src="${BRAND_LOCKUP_URL}"
                        alt="SPREE"
                        width="148"
                        height="36"
                        style="display:block;border:0;outline:none;text-decoration:none;height:36px;width:148px;"
                      />
                    </td>
                    <td align="right" valign="middle">
                      <span style="display:inline-block;padding:6px 12px;border-radius:999px;background-color:${params.badgeBg};border:1px solid ${params.badgeBorder};color:${params.badgeColor};font-size:10px;font-weight:800;letter-spacing:0.1em;text-transform:uppercase;">
                        ${escapeHtml(params.badgeLabel)}
                      </span>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>

            <tr>
              <td style="padding:26px 32px 14px 32px;">
                <p style="margin:0 0 8px 0;font-size:13px;font-weight:600;color:#A1A1AA;">${greeting}</p>
                <h1 style="margin:0 0 8px 0;font-size:23px;line-height:1.2;font-weight:800;letter-spacing:-0.02em;color:#FFFFFF;">
                  ${escapeHtml(params.headline)}
                </h1>
                <p style="margin:0;font-size:14px;line-height:1.6;color:#D4D4D8;">
                  ${escapeHtml(params.subline)}
                </p>
              </td>
            </tr>

            <tr>
              <td style="padding:6px 32px 20px 32px;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#09090B;border:1.5px solid ${params.accentColor};border-radius:20px;">
                  <tr>
                    <td align="center" style="padding:22px 20px;">
                      <div style="font-size:10px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#71717A;margin-bottom:8px;">
                        ${escapeHtml(params.heroLabel)}
                      </div>
                      <div style="font-size:34px;line-height:1.1;font-weight:800;letter-spacing:-0.03em;color:${params.accentColor};">
                        ${escapeHtml(params.heroAmount)}
                      </div>
                      ${
                        params.heroSub
                          ? `<div style="font-size:12px;color:#A1A1AA;margin-top:8px;">${escapeHtml(params.heroSub)}</div>`
                          : ''
                      }
                    </td>
                  </tr>
                </table>
              </td>
            </tr>

            <tr>
              <td style="padding:0 32px 22px 32px;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#15151B;border:1px solid #24242C;border-radius:16px;padding:4px 16px;">
                  ${rowsHtml}
                </table>
              </td>
            </tr>

            ${ctaHtml}
            ${noteHtml}

            <tr>
              <td style="padding:18px 32px;background-color:#0B0B0E;border-top:1px solid #1D1D23;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                  <tr>
                    <td align="left" valign="middle">
                      <p style="margin:0;font-size:11.5px;line-height:1.5;color:#71717A;">
                        <strong style="color:#E4E4E7;">SPREE</strong> &middot; Instant crypto checkout.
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

  async sendDepositReceiptEmail(params: {
    to: string;
    recipientName?: string;
    asset: string;
    cryptoAmount: number;
    netFundingUsd: number;
    platformFeeUsd: number;
    newBalanceUsd: number;
    explorerUrl: string;
    depositSignature: string;
    timestamp?: string;
  }): Promise<{ id: string }> {
    const timeStr = this.formatEmailTime(params.timestamp);
    const shortSig =
      params.depositSignature.length > 18
        ? `${params.depositSignature.slice(0, 8)}...${params.depositSignature.slice(-8)}`
        : params.depositSignature;

    const html = this.renderReceiptHtml({
      previewText: `+$${params.netFundingUsd.toFixed(2)} credited to your SPREE balance from ${params.cryptoAmount} ${params.asset}.`,
      badgeLabel: 'Deposit Credited',
      badgeBg: '#19240E',
      badgeBorder: '#4A7214',
      badgeColor: '#B8FF57',
      accentColor: '#B8FF57',
      recipientName: params.recipientName,
      headline: 'Your deposit has been credited.',
      subline: `We received your ${params.asset} deposit on Solana and added it to your SPREE spending balance.`,
      heroLabel: 'Credited to Balance',
      heroAmount: `+$${params.netFundingUsd.toFixed(2)}`,
      heroSub: `${params.cryptoAmount} ${params.asset} received`,
      rows: [
        { label: 'Asset', value: `${params.cryptoAmount} ${params.asset}` },
        { label: 'Deposit Fee (1%)', value: `$${params.platformFeeUsd.toFixed(2)}` },
        { label: 'Net Credited', value: `$${params.netFundingUsd.toFixed(2)}` },
        { label: 'Available Balance', value: `$${params.newBalanceUsd.toFixed(2)}` },
        { label: 'Solana Tx', value: shortSig },
        { label: 'Date', value: timeStr },
      ],
      cta: params.explorerUrl
        ? { label: 'View on Solana Explorer', url: params.explorerUrl }
        : undefined,
    });

    const text = [
      `SPREE Deposit Receipt`,
      `Credited: +$${params.netFundingUsd.toFixed(2)} (${params.cryptoAmount} ${params.asset})`,
      `Deposit fee: $${params.platformFeeUsd.toFixed(2)}`,
      `New balance: $${params.newBalanceUsd.toFixed(2)}`,
      `Date: ${timeStr}`,
      params.explorerUrl ? `Receipt: ${params.explorerUrl}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    return this.sendResend({
      to: params.to,
      subject: `Deposit confirmed: +$${params.netFundingUsd.toFixed(2)} (${params.asset}) credited to SPREE`,
      html,
      text,
    });
  }

  async sendTransferReceiptEmail(params: {
    to: string;
    recipientName?: string;
    merchantName: string;
    accountName: string;
    bankName: string;
    accountNumber: string;
    ngnAmount: number;
    usdAmount: number;
    ngnPerUsdRate: number;
    newBalanceUsd: number;
    reference: string;
    timestamp?: string;
  }): Promise<{ id: string }> {
    const timeStr = this.formatEmailTime(params.timestamp);
    const ngnFormatted = `₦${Math.round(params.ngnAmount).toLocaleString()}`;

    const html = this.renderReceiptHtml({
      previewText: `You paid ${ngnFormatted} to ${params.merchantName} with SPREE.`,
      badgeLabel: 'Payment Sent',
      badgeBg: '#19240E',
      badgeBorder: '#4A7214',
      badgeColor: '#B8FF57',
      accentColor: '#B8FF57',
      recipientName: params.recipientName,
      headline: `Paid ${ngnFormatted} to ${params.merchantName}.`,
      subline: 'Your bank transfer has been settled directly to the merchant.',
      heroLabel: 'Merchant Received',
      heroAmount: ngnFormatted,
      heroSub: `Charged $${params.usdAmount.toFixed(2)} (incl. 1% fee) at ₦${params.ngnPerUsdRate.toLocaleString()}/$1`,
      rows: [
        { label: 'Merchant', value: params.merchantName },
        { label: 'Recipient Name', value: params.accountName },
        { label: 'Bank', value: `${params.bankName} (${params.accountNumber})` },
        { label: 'Total Charged', value: `$${params.usdAmount.toFixed(2)} USDC` },
        { label: 'Remaining Balance', value: `$${params.newBalanceUsd.toFixed(2)}` },
        { label: 'Reference', value: params.reference },
        { label: 'Date', value: timeStr },
      ],
    });

    const text = [
      `SPREE Payment Receipt`,
      `Paid: ${ngnFormatted} to ${params.merchantName}`,
      `Recipient: ${params.accountName} (${params.bankName} ${params.accountNumber})`,
      `Charged: $${params.usdAmount.toFixed(2)} (incl. 1% fee) at ₦${params.ngnPerUsdRate.toLocaleString()}/$1`,
      `Remaining balance: $${params.newBalanceUsd.toFixed(2)}`,
      `Reference: ${params.reference}`,
      `Date: ${timeStr}`,
    ].join('\n');

    return this.sendResend({
      to: params.to,
      subject: `Payment receipt: ${ngnFormatted} paid to ${params.merchantName}`,
      html,
      text,
    });
  }

  async sendRefundReceiptEmail(params: {
    to: string;
    recipientName?: string;
    merchantName: string;
    ngnAmount: number;
    refundedUsd: number;
    newBalanceUsd: number;
    reason?: string | null;
    reference: string;
    timestamp?: string;
  }): Promise<{ id: string }> {
    const timeStr = this.formatEmailTime(params.timestamp);
    const ngnFormatted = `₦${Math.round(params.ngnAmount).toLocaleString()}`;

    const html = this.renderReceiptHtml({
      previewText: `Your $${params.refundedUsd.toFixed(2)} payment to ${params.merchantName} was automatically refunded to your SPREE balance.`,
      badgeLabel: 'Refunded',
      badgeBg: '#0C2133',
      badgeBorder: '#1E5F8A',
      badgeColor: '#7DD3FC',
      accentColor: '#38BDF8',
      recipientName: params.recipientName,
      headline: 'Your balance has been refunded.',
      subline: `The ${ngnFormatted} transfer to ${params.merchantName} could not be completed, so 100% of your charge (including fee) was automatically restored to your SPREE balance.`,
      heroLabel: 'Restored to Balance',
      heroAmount: `+$${params.refundedUsd.toFixed(2)}`,
      heroSub: `Full refund for ${ngnFormatted} checkout`,
      rows: [
        { label: 'Merchant', value: params.merchantName },
        { label: 'Original Amount', value: ngnFormatted },
        { label: 'Amount Refunded', value: `+$${params.refundedUsd.toFixed(2)}` },
        { label: 'Updated Balance', value: `$${params.newBalanceUsd.toFixed(2)}` },
        { label: 'Reference', value: params.reference },
        { label: 'Date', value: timeStr },
      ],
      note: params.reason
        ? `Reason: ${params.reason}`
        : 'No funds were lost. You can retry the checkout or use your restored balance anytime.',
    });

    const text = [
      `SPREE Refund Receipt`,
      `Restored: +$${params.refundedUsd.toFixed(2)} to your SPREE balance`,
      `Merchant: ${params.merchantName} (${ngnFormatted})`,
      `Updated balance: $${params.newBalanceUsd.toFixed(2)}`,
      params.reason ? `Reason: ${params.reason}` : '',
      `Reference: ${params.reference}`,
      `Date: ${timeStr}`,
    ]
      .filter(Boolean)
      .join('\n');

    return this.sendResend({
      to: params.to,
      subject: `Refund confirmed: +$${params.refundedUsd.toFixed(2)} restored to your SPREE balance`,
      html,
      text,
    });
  }
}
