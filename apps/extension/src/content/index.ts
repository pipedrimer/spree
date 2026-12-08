/**
 * Spree MV3 Content Script: In-Page Checkout Companion
 * Runs across top-level pages and cross-origin checkout iframes (`all_frames: true`),
 * renders a Shadow-DOM Obsidian + Electric Lime "Pay with Spree" assistant,
 * dispatches instant Naira transfers, and auto-clicks merchant confirmation hands-free.
 */

interface DetectedNigerianTransfer {
  merchantName: string;
  merchantUrl: string;
  channel: string;
  bankName: string;
  bankCode: string;
  accountNumber: string;
  ngnAmount: number;
  simulatePending: boolean;
}

const KNOWN_NIGERIAN_BANKS: Array<{ label: string; patterns: RegExp[] }> = [
  { label: 'Paystack-Titan', patterns: [/paystack[\s-]*titan/i, /titan[\s-]*paystack/i, /titan trust/i] },
  {
    label: 'Orokam Microfinance Bank Ltd',
    patterns: [/\borokam\b/i, /\bok\s*mfb\b/i, /flutterwave\s*mfb/i],
  },
  {
    label: 'Flutterwave Technology Solutions Limited',
    patterns: [/flutterwave\s*(?:technology|bank)/i, /bank\s*name[\s:\n\r]+flutterwave\b/i],
  },
  { label: 'Nombank MFB', patterns: [/\bnomba\b/i, /\bnombank\b/i] },
  { label: 'CashConnect Microfinance Bank', patterns: [/cash\s*connect/i] },
  { label: 'SafeTrust', patterns: [/safe\s*trust/i] },
  { label: 'Wema Bank', patterns: [/\bwema\b/i, /\balat\b/i] },
  { label: 'Providus Bank', patterns: [/\bprovidus\b/i] },
  { label: '9Payment Service Bank', patterns: [/\b9psb\b/i, /9\s*payment\s*service/i, /9payment/i] },
  { label: 'SafeHaven MFB', patterns: [/safe\s*haven/i] },
  { label: 'Globus Bank', patterns: [/\bglobus\b/i] },
  { label: 'VFD Microfinance Bank', patterns: [/\bvfd\b/i, /\bvbank\b/i] },
  { label: 'Parallex Bank', patterns: [/\bparallex\b/i] },
  { label: 'Sterling Bank', patterns: [/\bsterling\b/i] },
  { label: 'Moniepoint MFB', patterns: [/\bmoniepoint\b/i, /\bmonnify\b/i] },
  { label: 'OPay', patterns: [/\bopay\b/i, /\bpaycom\b/i] },
  { label: 'PalmPay', patterns: [/\bpalmpay\b/i] },
  { label: 'Kuda Bank', patterns: [/\bkuda\b/i] },
  { label: 'Guaranty Trust Bank', patterns: [/guaranty trust/i, /\bgtbank\b/i, /\bgt\s*bank\b/i, /\bgtb\b/i, /\bgtco\b/i] },
  { label: 'Access Bank', patterns: [/\baccess\s*bank\b/i] },
  { label: 'Zenith Bank', patterns: [/\bzenith\s*bank\b/i] },
  { label: 'United Bank for Africa', patterns: [/\buba\b/i, /united bank for africa/i] },
  { label: 'First Bank of Nigeria', patterns: [/first\s*bank/i] },
  { label: 'Fidelity Bank', patterns: [/\bfidelity\s*bank\b/i] },
  { label: 'Stanbic IBTC Bank', patterns: [/stanbic/i] },
  { label: 'First City Monument Bank', patterns: [/\bfcmb\b/i, /first city monument/i] },
  { label: 'Polaris Bank', patterns: [/\bpolaris\b/i] },
  { label: 'Keystone Bank', patterns: [/\bkeystone\b/i] },
  { label: 'Union Bank of Nigeria', patterns: [/\bunion\s*bank\b/i] },
  { label: 'Ecobank Nigeria', patterns: [/\becobank\b/i] },
  { label: 'Jaiz Bank', patterns: [/\bjaiz\b/i] },
  { label: 'Lotus Bank', patterns: [/\blotus\s*bank\b/i] },
  { label: 'TAJBank', patterns: [/\btaj\s*bank\b/i, /\btajbank\b/i] },
  { label: 'SunTrust Bank', patterns: [/sun\s*trust/i] },
  { label: 'Optimus Bank', patterns: [/\boptimus\s*bank\b/i] },
  { label: 'PremiumTrust Bank', patterns: [/premium\s*trust/i] },
  { label: 'Signature Bank', patterns: [/signature\s*bank/i] },
  { label: 'Paga', patterns: [/\bpaga\b/i] },
  { label: 'FairMoney MFB', patterns: [/fair\s*money/i] },
  { label: 'Rubies MFB', patterns: [/\brubies\b/i] },
  { label: 'HopePSB', patterns: [/hope\s*psb/i, /hope\s*payment/i] },
  { label: 'MoMo PSB', patterns: [/\bmomo\s*psb\b/i] },
  { label: 'SmartCash PSB', patterns: [/smart\s*cash/i] },
  { label: 'Carbon', patterns: [/\bcarbon\s*(?:mfb|bank)?\b/i] },
];

const SPREE_SVG_MARK = `<svg width="28" height="30" viewBox="12 10 40 44" fill="none"><path d="M16 26L38 14L48 26L26 38L16 26Z" fill="#B8FF57"/><path d="M16 38L38 26L48 38L26 50L16 38Z" fill="#FFFFFF"/></svg>`;

function extractNgnAmount(text: string): number | null {
  const patterns = [
    /(?:₦|NGN)\s*([\d,]+(?:\.\d{1,2})?)/i,
    /([\d,]+(?:\.\d{1,2})?)\s*NGN\b/i,
    /(?:transfer|pay|amount|total)\s*(?:exact|exactly)?\s*(?:₦|NGN|N)?\s*([\d,]{3,}(?:\.\d{1,2})?)/i,
  ];
  for (const regex of patterns) {
    const m = text.match(regex);
    if (m?.[1]) {
      const value = Number(m[1].replace(/,/g, ''));
      if (Number.isFinite(value) && value >= 50 && value <= 50_000_000) return value;
    }
  }
  return null;
}

function extractNubanAccount(text: string): string | null {
  const contextual = text.match(
    /(?:account\s*(?:number|no\.?)?|nuban|transfer\s*to)(?:[\s:#-]|copy){0,40}(\d{10}|\d{3}[\s-]\d{3}[\s-]\d{4})\b/i
  );
  if (contextual?.[1]) return contextual[1].replace(/\D/g, '');

  const matches = text.match(/\b(\d{10})\b/g) ?? [];
  for (const candidate of matches) {
    if (!/^(?:070|080|081|090|091|234)/.test(candidate)) return candidate;
  }
  return null;
}

function extractBankNearCheckout(
  text: string,
  accountNumber: string
): { label: string; patterns: RegExp[] } | undefined {
  // 1) First inspect explicit "Bank Name: ..." / "Bank: ..." label right inside the transfer modal
  const labeled = text.match(/bank(?:\s*name)?\s*[:\n\r-]\s*([^\n\r]{2,64})/i);
  if (labeled?.[1]) {
    const snippet = labeled[1].trim();
    const matchLabeled = KNOWN_NIGERIAN_BANKS.find((b) => b.patterns.some((p) => p.test(snippet)));
    if (matchLabeled) return matchLabeled;
    if (/orokam|ok\s*mfb|flutterwave\s*mfb/i.test(snippet)) {
      return { label: 'Orokam Microfinance Bank Ltd', patterns: [] };
    }
    if (/flutterwave/i.test(snippet)) {
      return { label: 'Flutterwave Technology Solutions Limited', patterns: [] };
    }
    if (/nomba|nombank/i.test(snippet)) {
      return { label: 'Nombank MFB', patterns: [] };
    }
  }

  // 2) Next inspect a tight window around the 10-digit account number so sidebar items like "Pay with OPay" do not hijack it
  const acctIdx = text.indexOf(accountNumber);
  if (acctIdx !== -1) {
    const windowText = text.slice(Math.max(0, acctIdx - 260), Math.min(text.length, acctIdx + 260));
    const matchNearby = KNOWN_NIGERIAN_BANKS.find((b) =>
      b.patterns.some((p) => p.test(windowText))
    );
    if (matchNearby) return matchNearby;
  }

  // 3) Fallback to full-page match
  return KNOWN_NIGERIAN_BANKS.find((b) => b.patterns.some((p) => p.test(text)));
}

function detectNigerianTransferModal(): DetectedNigerianTransfer | null {
  const host = window.location.hostname.toLowerCase();
  if (host === 'spendingspree.xyz' || host.endsWith('.spendingspree.xyz')) {
    return null;
  }

  const node = document.querySelector<HTMLElement>('[data-spree-transfer-checkout]');
  if (node) {
    const ngnAmount = Number(node.dataset.spreeAmountNgn ?? 0);
    const accountNumber = (node.dataset.spreeAccountNumber ?? '').trim();
    const bankName = (node.dataset.spreeBankName ?? '').trim();
    const bankCode = (node.dataset.spreeBankCode ?? bankName).trim();
    if (ngnAmount > 0 && /^\d{10}$/.test(accountNumber) && bankName) {
      return {
        merchantName: node.dataset.spreeMerchant ?? document.title,
        merchantUrl: window.location.href,
        channel: node.dataset.spreeChannel ?? 'paystack',
        bankName,
        bankCode,
        accountNumber,
        ngnAmount,
        simulatePending: node.dataset.spreeSimulatePending === 'true',
      };
    }
  }

  const text = (document.body?.innerText || '').slice(0, 12_000);
  if (!text) return null;

  const isKnownGatewayHost =
    host.includes('paystack') ||
    host.includes('flutterwave') ||
    host.includes('ravepay') ||
    host.includes('korapay') ||
    host.includes('monnify') ||
    host.includes('moniepoint') ||
    host.includes('nomba') ||
    host.includes('squadco') ||
    host.includes('habaripay') ||
    host.includes('interswitch') ||
    host.includes('quickteller') ||
    host.includes('remita') ||
    host.includes('opay') ||
    host.includes('palmpay') ||
    host.includes('seerbit') ||
    host.includes('budpay') ||
    host.includes('ercaspay') ||
    host.includes('payaza') ||
    host.includes('fincra') ||
    host.includes('credocentral') ||
    host.includes('hydrogenpay') ||
    host.includes('alatpay') ||
    host.includes('xpresspay') ||
    host.includes('coralpay') ||
    host.includes('klasha') ||
    host.includes('voguepay') ||
    host.includes('payvessel') ||
    host.includes('lenco') ||
    host.includes('kongapay') ||
    host.includes('jumiapay') ||
    host.includes('mainstack') ||
    host.includes('chowdeck') ||
    host.includes('bumpa') ||
    host.includes('selar');

  const hasTransferIntent =
    isKnownGatewayHost ||
    /(?:bank\s*transfer|pay\s*with\s*transfer|transfer\s*exact|account\s*number|i['’]?ve\s*sent\s*the\s*money|i\s*have\s*made\s*this\s*bank\s*transfer|i\s*have\s*paid|verify\s*payment)/i.test(
      text
    );

  if (!hasTransferIntent) return null;

  const accountNumber = extractNubanAccount(text);
  const ngnAmount = extractNgnAmount(text);
  const matchedBank = accountNumber ? extractBankNearCheckout(text, accountNumber) : undefined;
  if (!accountNumber || !ngnAmount || !matchedBank) return null;

  let channel = 'shop';
  if (host.includes('paystack') || /paystack/i.test(text)) channel = 'paystack';
  else if (host.includes('flutterwave') || host.includes('ravepay') || /flutterwave/i.test(text))
    channel = 'flutterwave';
  else if (host.includes('korapay') || /korapay/i.test(text)) channel = 'korapay';
  else if (host.includes('monnify') || /monnify/i.test(text)) channel = 'monnify';

  const merchantLabel =
    (document.title && !/paystack|flutterwave|korapay|checkout/i.test(document.title)
      ? document.title.slice(0, 48)
      : host.replace(/^(?:www\.|checkout\.|standard\.)/, '')) || 'Merchant';

  return {
    merchantName: merchantLabel,
    merchantUrl: window.location.href,
    channel,
    bankName: matchedBank.label,
    bankCode: matchedBank.label,
    accountNumber,
    ngnAmount,
    simulatePending: false,
  };
}

function tryAutoClickMerchantConfirmButton(): { clicked: boolean; label: string | null } {
  const explicit = document.querySelector<HTMLElement>('[data-spree-confirm-transfer="true"]');
  if (explicit) {
    explicit.click();
    return { clicked: true, label: explicit.textContent?.trim() || "I've sent the money" };
  }

  const confirmPattern =
    /(?:i['’]?ve\s*sent\s*the\s*money|i\s*have\s*sent\s*the\s*money|i\s*have\s*made\s*this\s*bank\s*transfer|i['’]?ve\s*made\s*the\s*transfer|i['’]?ve\s*paid|i\s*have\s*paid|confirm\s*transfer|confirm\s*payment|verify\s*payment|verify\s*transfer|paid\s*via\s*transfer|completed\s*transfer)/i;

  const buttons = Array.from(
    document.querySelectorAll<HTMLElement>('button, a[role="button"], input[type="button"], input[type="submit"]')
  );
  for (const el of buttons) {
    const label = (el.textContent || (el as HTMLInputElement).value || '').trim();
    if (confirmPattern.test(label) && !(el as HTMLButtonElement).disabled) {
      el.click();
      return { clicked: true, label };
    }
  }
  return { clicked: false, label: null };
}

function sendBgMessage<T>(payload: Record<string, unknown>): Promise<T> {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(payload, (response) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      if (!response?.ok) {
        reject(new Error(response?.error || 'Spree request failed'));
        return;
      }
      resolve(response.data as T);
    });
  });
}

const BILL_LIME_SVG = `<svg width="38" height="21" viewBox="0 0 38 21" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect x="1" y="1" width="36" height="19" rx="4" fill="#B8FF57" stroke="#09090B" stroke-width="1.8"/>
  <rect x="3.5" y="3.5" width="31" height="14" rx="2.2" stroke="#09090B" stroke-width="1" stroke-opacity="0.35"/>
  <path d="M9 1.8L16 1.8L11 19.2L4 19.2Z" fill="#FFFFFF" fill-opacity="0.34"/>
  <ellipse cx="19" cy="10.5" rx="6.2" ry="5.6" fill="#FFFFFF" stroke="#09090B" stroke-width="1.3"/>
  <text x="19" y="13.5" text-anchor="middle" fill="#09090B" font-family="Bricolage Grotesque,system-ui,sans-serif" font-weight="800" font-size="9.5">₦</text>
  <circle cx="7.2" cy="10.5" r="1.4" fill="#09090B"/>
  <circle cx="30.8" cy="10.5" r="1.4" fill="#09090B"/>
</svg>`;

const BILL_DARK_SVG = `<svg width="38" height="21" viewBox="0 0 38 21" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect x="1" y="1" width="36" height="19" rx="4" fill="#141418" stroke="#B8FF57" stroke-width="1.6"/>
  <rect x="3.5" y="3.5" width="31" height="14" rx="2.2" stroke="#B8FF57" stroke-width="0.9" stroke-opacity="0.4"/>
  <path d="M22 1.8L29 1.8L24 19.2L17 19.2Z" fill="#B8FF57" fill-opacity="0.16"/>
  <ellipse cx="19" cy="10.5" rx="6.2" ry="5.6" fill="#09090B" stroke="#B8FF57" stroke-width="1.3"/>
  <text x="19" y="13.5" text-anchor="middle" fill="#B8FF57" font-family="Bricolage Grotesque,system-ui,sans-serif" font-weight="800" font-size="9.5">₦</text>
  <circle cx="7.2" cy="10.5" r="1.4" fill="#B8FF57"/>
  <circle cx="30.8" cy="10.5" r="1.4" fill="#B8FF57"/>
</svg>`;

const BILL_WHITE_SVG = `<svg width="36" height="20" viewBox="0 0 38 21" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect x="1" y="1" width="36" height="19" rx="4" fill="#FFFFFF" stroke="#09090B" stroke-width="1.8"/>
  <rect x="3.5" y="3.5" width="31" height="14" rx="2.2" stroke="#09090B" stroke-width="0.9" stroke-opacity="0.25"/>
  <ellipse cx="19" cy="10.5" rx="6.2" ry="5.6" fill="#B8FF57" stroke="#09090B" stroke-width="1.3"/>
  <text x="19" y="13.5" text-anchor="middle" fill="#09090B" font-family="Bricolage Grotesque,system-ui,sans-serif" font-weight="800" font-size="9.5">₦</text>
  <circle cx="7.2" cy="10.5" r="1.3" fill="#09090B"/>
  <circle cx="30.8" cy="10.5" r="1.3" fill="#09090B"/>
</svg>`;

const SPREE_BLACK_CIRCLE_MARK = `<svg width="26" height="26" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
  <circle cx="32" cy="32" r="32" fill="#09090B"/>
  <path d="M12 25L39 10L52 25L25 40L12 25Z" fill="#B8FF57"/>
  <path d="M12 39L39 24L52 39L25 54L12 39Z" fill="#FFFFFF"/>
</svg>`;

function buildContinuousMoneySprayHtml(compact = false): string {
  const bills = compact
    ? [
        { cls: 'bill b-arc1', delay: '0s', dur: '2.2s', svg: BILL_LIME_SVG },
        { cls: 'bill b-arc2', delay: '-0.55s', dur: '2.4s', svg: BILL_WHITE_SVG },
        { cls: 'bill b-arc3', delay: '-1.1s', dur: '2.1s', svg: BILL_DARK_SVG },
        { cls: 'bill b-arc4', delay: '-1.65s', dur: '2.35s', svg: BILL_LIME_SVG },
        { cls: 'bill b-arc2', delay: '-1.95s', dur: '2.25s', svg: BILL_LIME_SVG },
        { cls: 'bill b-arc1', delay: '-1.35s', dur: '2.5s', svg: BILL_WHITE_SVG },
      ]
    : [
        { cls: 'bill b-arc1', delay: '0s', dur: '2.15s', svg: BILL_LIME_SVG },
        { cls: 'bill b-arc2', delay: '-0.3s', dur: '2.35s', svg: BILL_WHITE_SVG },
        { cls: 'bill b-arc3', delay: '-0.62s', dur: '2.1s', svg: BILL_DARK_SVG },
        { cls: 'bill b-arc4', delay: '-0.95s', dur: '2.45s', svg: BILL_LIME_SVG },
        { cls: 'bill b-arc1', delay: '-1.28s', dur: '2.25s', svg: BILL_WHITE_SVG },
        { cls: 'bill b-arc3', delay: '-1.58s', dur: '2.3s', svg: BILL_LIME_SVG },
        { cls: 'bill b-arc2', delay: '-1.88s', dur: '2.2s', svg: BILL_DARK_SVG },
        { cls: 'bill b-arc4', delay: '-2.12s', dur: '2.4s', svg: BILL_LIME_SVG },
      ];

  return bills
    .map(
      (b) =>
        `<span class="${b.cls}" style="animation-delay:${b.delay};animation-duration:${b.dur};">${b.svg}</span>`
    )
    .join('');
}

let mountedActive: DetectedNigerianTransfer | null = null;
let updateOverlayTarget: ((next: DetectedNigerianTransfer) => void) | null = null;

function mountSpreeTransferOverlay(initial: DetectedNigerianTransfer) {
  mountedActive = initial;
  if (document.getElementById('spree-extension-host')) {
    updateOverlayTarget?.(initial);
    return;
  }

  document.documentElement.setAttribute('data-spree-extension-installed', 'true');
  window.dispatchEvent(new CustomEvent('spree:extension-ready'));

  const host = document.createElement('div');
  host.id = 'spree-extension-host';
  host.style.cssText =
    'position:fixed !important;inset:auto 22px 22px auto !important;margin:0 !important;padding:0 !important;border:none !important;background:transparent !important;overflow:visible !important;z-index:2147483647 !important;pointer-events:auto !important;font-family:"DM Sans",Inter,system-ui,-apple-system,sans-serif;';
  // Promote into Chrome Top Layer so secured <dialog> / Radix / MUI modals with body{pointer-events:none} cannot block clicks
  try {
    host.setAttribute('popover', 'manual');
  } catch {
    // ignore if browser does not support popover
  }
  (document.documentElement || document.body).appendChild(host);
  try {
    (host as HTMLElement & { showPopover?: () => void }).showPopover?.();
  } catch {
    // fallback to fixed z-index positioning
  }

  const shadow = host.attachShadow({ mode: 'open' });
  let isOpen = false;
  let active = initial;

  const styles = `
    @import url('https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,700;12..96,800&family=DM+Sans:opsz,wght@9..40,500;9..40,600;9..40,700&family=Unbounded:wght@800;900&display=swap');
    * { box-sizing: border-box; margin: 0; padding: 0; -webkit-font-smoothing: antialiased; }

    /* Floating Pill Wrapper + 3D Money Spray Stage (No Money Gun Icon: Pure 3D Bills) */
    .pill-wrap {
      position: relative;
      display: inline-flex;
      align-items: center;
      overflow: visible;
    }
    .money-stage {
      position: absolute;
      right: 18px;
      bottom: 34px;
      width: 150px;
      height: 92px;
      pointer-events: none;
      perspective: 460px;
      transform-style: preserve-3d;
      overflow: visible;
      z-index: 2;
    }
    .money-stage-modal {
      position: absolute;
      right: 42px;
      top: 6px;
      width: 150px;
      height: 82px;
      pointer-events: none;
      perspective: 460px;
      transform-style: preserve-3d;
      overflow: visible;
      z-index: 6;
    }
    .burst-stage {
      position: absolute;
      inset: -44px -14px auto -14px;
      height: 110px;
      pointer-events: none;
      perspective: 520px;
      transform-style: preserve-3d;
      overflow: visible;
      z-index: 10;
    }

    .bill {
      position: absolute;
      right: 12px;
      bottom: 0;
      display: block;
      transform-style: preserve-3d;
      will-change: transform, opacity;
      filter: drop-shadow(0 6px 8px rgba(0,0,0,0.34));
      animation-timing-function: cubic-bezier(0.22, 0.72, 0.28, 1);
      animation-iteration-count: infinite;
    }
    .b-arc1 { animation-name: billSprayArc1; }
    .b-arc2 { animation-name: billSprayArc2; }
    .b-arc3 { animation-name: billSprayArc3; }
    .b-arc4 { animation-name: billSprayArc4; }

    /* 7-Frame 3D Money-Spray Keyframes (4 Natural Fan Trajectories) */
    @keyframes billSprayArc1 {
      0%   { opacity: 0;   transform: translate3d(0px, 10px, -28px)   rotateX(68deg)  rotateY(-32deg) rotateZ(-22deg) scale(0.32); }
      10%  { opacity: 1;   transform: translate3d(-12px, -14px, 24px) rotateX(22deg)  rotateY(36deg)  rotateZ(-14deg) scale(0.86); }
      26%  { opacity: 1;   transform: translate3d(-34px, -38px, 52px) rotateX(-24deg) rotateY(128deg) rotateZ(4deg)   scale(1.02); }
      46%  { opacity: 1;   transform: translate3d(-62px, -54px, 38px) rotateX(18deg)  rotateY(228deg) rotateZ(18deg)  scale(0.96); }
      68%  { opacity: 0.85;transform: translate3d(-88px, -48px, 14px) rotateX(-16deg) rotateY(320deg) rotateZ(28deg)  scale(0.84); }
      85%  { opacity: 0.42;transform: translate3d(-106px,-32px, -4px) rotateX(20deg)  rotateY(395deg) rotateZ(38deg)  scale(0.7);  }
      100% { opacity: 0;   transform: translate3d(-120px,-16px,-18px) rotateX(40deg)  rotateY(450deg) rotateZ(46deg)  scale(0.55); }
    }

    @keyframes billSprayArc2 {
      0%   { opacity: 0;   transform: translate3d(4px, 10px, -22px)   rotateX(62deg)  rotateY(24deg)  rotateZ(-10deg) scale(0.34); }
      11%  { opacity: 1;   transform: translate3d(-2px, -20px, 32px)  rotateX(12deg)  rotateY(78deg)  rotateZ(-2deg)  scale(0.9);  }
      28%  { opacity: 1;   transform: translate3d(-16px, -48px, 60px) rotateX(-30deg) rotateY(164deg) rotateZ(14deg)  scale(1.05); }
      48%  { opacity: 1;   transform: translate3d(-36px, -66px, 40px) rotateX(24deg)  rotateY(260deg) rotateZ(24deg)  scale(0.94); }
      70%  { opacity: 0.82;transform: translate3d(-56px, -60px, 16px) rotateX(-20deg) rotateY(348deg) rotateZ(32deg)  scale(0.82); }
      86%  { opacity: 0.38;transform: translate3d(-72px, -44px, -6px) rotateX(18deg)  rotateY(420deg) rotateZ(40deg)  scale(0.68); }
      100% { opacity: 0;   transform: translate3d(-84px, -26px,-16px) rotateX(36deg)  rotateY(475deg) rotateZ(48deg)  scale(0.54); }
    }

    @keyframes billSprayArc3 {
      0%   { opacity: 0;   transform: translate3d(-4px, 12px, -26px)  rotateX(70deg)  rotateY(-45deg) rotateZ(-28deg) scale(0.32); }
      10%  { opacity: 1;   transform: translate3d(-22px, -10px, 18px) rotateX(26deg)  rotateY(18deg)  rotateZ(-18deg) scale(0.84); }
      27%  { opacity: 1;   transform: translate3d(-50px, -28px, 44px) rotateX(-18deg) rotateY(108deg) rotateZ(-6deg)  scale(0.98); }
      48%  { opacity: 1;   transform: translate3d(-82px, -36px, 28px) rotateX(22deg)  rotateY(205deg) rotateZ(10deg)  scale(0.9);  }
      70%  { opacity: 0.78;transform: translate3d(-110px,-28px, 6px)  rotateX(-14deg) rotateY(298deg) rotateZ(22deg)  scale(0.78); }
      86%  { opacity: 0.35;transform: translate3d(-128px,-14px,-10px) rotateX(16deg)  rotateY(372deg) rotateZ(32deg)  scale(0.64); }
      100% { opacity: 0;   transform: translate3d(-142px, 0px, -22px) rotateX(34deg)  rotateY(430deg) rotateZ(40deg)  scale(0.5);  }
    }

    @keyframes billSprayArc4 {
      0%   { opacity: 0;   transform: translate3d(8px, 10px, -20px)   rotateX(58deg)  rotateY(35deg)  rotateZ(4deg)   scale(0.34); }
      12%  { opacity: 1;   transform: translate3d(12px, -18px, 34px)  rotateX(14deg)  rotateY(96deg)  rotateZ(12deg)  scale(0.88); }
      29%  { opacity: 1;   transform: translate3d(8px, -44px, 56px)   rotateX(-28deg) rotateY(190deg) rotateZ(22deg)  scale(1.0);  }
      50%  { opacity: 1;   transform: translate3d(-6px, -62px, 34px)  rotateX(20deg)  rotateY(286deg) rotateZ(30deg)  scale(0.9);  }
      72%  { opacity: 0.76;transform: translate3d(-22px, -56px, 10px) rotateX(-18deg) rotateY(372deg) rotateZ(36deg)  scale(0.76); }
      87%  { opacity: 0.34;transform: translate3d(-34px, -40px, -8px) rotateX(16deg)  rotateY(438deg) rotateZ(44deg)  scale(0.62); }
      100% { opacity: 0;   transform: translate3d(-44px, -22px,-20px) rotateX(32deg)  rotateY(495deg) rotateZ(52deg)  scale(0.5);  }
    }

    /* One-shot 3D Payment Burst Particle */
    .burst-bill {
      position: absolute;
      left: 50%;
      top: 52px;
      transform-style: preserve-3d;
      will-change: transform, opacity;
      filter: drop-shadow(0 8px 10px rgba(0,0,0,0.36));
      animation: billBurstFly var(--dur, 1.15s) cubic-bezier(0.16, 0.84, 0.32, 1) var(--delay, 0s) forwards;
    }
    @keyframes billBurstFly {
      0%   { opacity: 0; transform: translate3d(0, 8px, -20px) rotateX(60deg) rotateY(0deg) rotateZ(0deg) scale(0.35); }
      14%  { opacity: 1; transform: translate3d(calc(var(--dx) * 0.35), calc(var(--dy) * 0.45), 42px) rotateX(-18deg) rotateY(110deg) rotateZ(calc(var(--rz) * 0.4)) scale(1.06); }
      55%  { opacity: 1; transform: translate3d(calc(var(--dx) * 0.82), calc(var(--dy) * 0.96), 28px) rotateX(24deg) rotateY(280deg) rotateZ(calc(var(--rz) * 0.85)) scale(0.94); }
      100% { opacity: 0; transform: translate3d(var(--dx), calc(var(--dy) + 26px), -14px) rotateX(-20deg) rotateY(460deg) rotateZ(var(--rz)) scale(0.6); }
    }

    @media (prefers-reduced-motion: reduce) {
      .bill, .burst-bill { animation: none !important; opacity: 0 !important; }
    }

    /* Branded Floating Pill: Editorial Typographic Lockup */
    .pill {
      position: relative;
      z-index: 3;
      display: flex; align-items: center; gap: 11px;
      background: linear-gradient(180deg, #17171D 0%, #09090B 100%);
      color: #FFFFFF;
      border: 2px solid #B8FF57;
      padding: 8px 9px 8px 10px; border-radius: 999px; cursor: pointer;
      box-shadow: 0 5px 0 #09090B, 0 18px 40px rgba(0,0,0,0.48), inset 0 1px 0 rgba(255,255,255,0.08);
      font-family: "DM Sans", Inter, system-ui, sans-serif;
      text-align: left;
      transition: transform 0.16s ease, box-shadow 0.16s ease;
    }
    .pill:hover {
      transform: translateY(-2px);
      box-shadow: 0 7px 0 #09090B, 0 24px 48px rgba(0,0,0,0.55), 0 0 24px rgba(184,255,87,0.26);
    }
    .pill:hover .pill-arrow svg {
      transform: translateX(2px);
    }
    .pill:hover ~ .money-stage .bill {
      filter: drop-shadow(0 8px 12px rgba(184,255,87,0.24));
    }
    .pill-copy {
      display: flex; flex-direction: column; gap: 1px; padding-right: 4px;
    }
    .pill-eyebrow {
      font-family: "Unbounded", "DM Sans", sans-serif;
      font-size: 8.5px; font-weight: 800; letter-spacing: 0.04em;
      text-transform: uppercase; color: #A1A1AA; line-height: 1.2;
    }
    .pill-eyebrow-brand {
      font-weight: 900;
      background: linear-gradient(108deg, #B8FF57 0%, #B8FF57 49%, #FFFFFF 49.5%, #FFFFFF 100%);
      -webkit-background-clip: text;
      background-clip: text;
      -webkit-text-fill-color: transparent;
      color: transparent;
    }
    .pill-amount-row {
      display: inline-flex; align-items: baseline; gap: 2px; line-height: 1;
      font-family: "Bricolage Grotesque", "Outfit", system-ui, sans-serif;
    }
    .pill-curr {
      font-size: 13px; font-weight: 800; color: #B8FF57;
      transform: translateY(-1px);
    }
    .pill-num {
      font-size: 20px; font-weight: 800; letter-spacing: -0.04em;
      color: #FFFFFF; font-variant-numeric: tabular-nums;
    }
    .pill-arrow {
      width: 32px; height: 32px; border-radius: 999px;
      background: #B8FF57; color: #09090B;
      display: flex; align-items: center; justify-content: center;
      flex-shrink: 0;
      box-shadow: inset 0 -1px 0 rgba(9,9,11,0.18);
    }
    .pill-arrow svg {
      transition: transform 0.16s ease;
    }

    /* Compact Branded Checkout Modal */
    .drawer-wrap {
      position: relative;
      overflow: visible;
      font-family: "DM Sans", Inter, system-ui, sans-serif;
    }
    .drawer {
      position: relative;
      z-index: 3;
      width: 344px; max-width: calc(100vw - 24px);
      background: #09090B; color: #FAFAFA; border-radius: 24px;
      border: 2px solid #09090B;
      box-shadow: 0 8px 0 #09090B, 0 28px 64px rgba(0,0,0,0.58);
      overflow: hidden;
    }
    .header {
      position: relative;
      background: #B8FF57;
      color: #09090B;
      padding: 12px 16px;
      border-bottom: 2px solid #09090B;
      display: flex; justify-content: space-between; align-items: center;
    }
    .brand {
      display: flex; align-items: center; gap: 8px; color: #09090B;
    }
    .brand-word {
      font-family: "Unbounded", "Bricolage Grotesque", sans-serif;
      font-size: 15px; font-weight: 900; letter-spacing: -0.055em;
      text-transform: uppercase; line-height: 1;
      display: inline-flex; align-items: baseline;
    }
    .tag {
      font-family: "DM Sans", system-ui, sans-serif;
      font-size: 9.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em;
      color: #09090B; border: 1.5px solid #09090B; padding: 2px 7px; border-radius: 999px;
    }
    .close {
      background: #09090B; border: none; color: #B8FF57; cursor: pointer;
      width: 26px; height: 26px; border-radius: 999px; font-size: 16px; font-weight: 700;
      display: flex; align-items: center; justify-content: center;
      transition: transform 0.14s ease;
    }
    .close:hover { transform: scale(1.08); }
    .body { padding: 16px; display: flex; flex-direction: column; gap: 11px; font-size: 13px; }

    /* Hero Amount Centerpiece Card */
    .hero-card {
      position: relative;
      background:
        radial-gradient(120% 95% at 95% 0%, rgba(184,255,87,0.14) 0%, rgba(184,255,87,0) 60%),
        linear-gradient(180deg, #16161C 0%, #111115 100%);
      border: 1px solid rgba(255,255,255,0.09);
      border-radius: 18px;
      padding: 16px 16px 15px;
      display: flex; flex-direction: column; gap: 10px;
    }
    .merchant-pill {
      display: inline-flex; align-items: center; gap: 6px;
      max-width: 100%;
    }
    .merchant-dot {
      width: 7px; height: 7px; border-radius: 999px;
      background: #B8FF57; box-shadow: 0 0 8px rgba(184,255,87,0.7);
      flex-shrink: 0;
    }
    .merchant-name {
      font-size: 12.5px; font-weight: 600; color: #D4D4D8;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      letter-spacing: -0.01em;
    }
    .amount-block {
      display: flex; flex-direction: column; gap: 3px;
    }
    .amount-label {
      font-size: 9.5px; font-weight: 700; letter-spacing: 0.1em;
      text-transform: uppercase; color: #71717A;
    }
    .hero-amount {
      display: inline-flex; align-items: baseline; gap: 3px;
      font-family: "Bricolage Grotesque", "Outfit", system-ui, sans-serif;
      line-height: 0.96;
    }
    .hero-curr {
      font-size: 22px; font-weight: 800; color: #B8FF57;
      transform: translateY(-2px);
    }
    .hero-num {
      font-size: 40px; font-weight: 800; letter-spacing: -0.045em;
      color: #FFFFFF; font-variant-numeric: tabular-nums;
    }
    .hero-dec {
      font-size: 17px; font-weight: 700; letter-spacing: -0.02em;
      color: #52525B; font-variant-numeric: tabular-nums;
    }

    /* Clean Balance Pill Strip */
    .balance-strip {
      display: flex; align-items: center; justify-content: space-between; gap: 10px;
      background: #141418; border: 1px solid rgba(255,255,255,0.07);
      border-radius: 14px; padding: 10px 14px;
    }
    .balance-label {
      font-size: 12px; font-weight: 500; color: #A1A1AA;
    }
    .balance-val {
      display: inline-flex; align-items: center; gap: 6px;
      font-family: "Bricolage Grotesque", "Outfit", system-ui, sans-serif;
      font-size: 16px; font-weight: 800; letter-spacing: -0.02em;
      font-variant-numeric: tabular-nums;
    }
    .balance-val.ok { color: #B8FF57; }
    .balance-val.low { color: #FCA5A5; }
    .balance-dot {
      width: 6px; height: 6px; border-radius: 999px;
    }
    .balance-dot.ok { background: #34D399; }
    .balance-dot.low { background: #F87171; }

    .muted { color: #A1A1AA; font-size: 12px; }
    .btn {
      width: 100%; border: 2px solid #09090B; border-radius: 15px; padding: 13px 16px;
      font-family: "Bricolage Grotesque", "Outfit", system-ui, sans-serif;
      font-size: 15px; font-weight: 800; letter-spacing: -0.02em; cursor: pointer;
      display: inline-flex; align-items: center; justify-content: center; gap: 7px;
      transition: background 0.15s ease, transform 0.1s ease;
    }
    .btn-primary { background: #B8FF57; color: #09090B; }
    .btn-primary:hover { background: #c8ff7a; }
    .btn-primary:active { transform: scale(0.99); }
    .btn-primary:disabled { opacity: 0.38; cursor: not-allowed; }
    .status { padding: 10px 12px; border-radius: 13px; font-size: 12px; line-height: 1.4; }
    .status-ok { background: rgba(16,185,129,0.12); color: #A7F3D0; border: 1px solid rgba(16,185,129,0.28); }
    .status-err { background: rgba(239,68,68,0.12); color: #FECACA; border: 1px solid rgba(239,68,68,0.28); }
    .status-warn { background: rgba(184,255,87,0.1); color: #E4FFA8; border: 1px solid rgba(184,255,87,0.25); }
    .attr {
      display: flex; align-items: center; justify-content: center;
      padding-top: 4px;
    }
    .attr-pill {
      display: inline-flex; align-items: center; gap: 6px;
      padding: 4px 10px; border-radius: 999px;
      background: #15151B; border: 1px solid rgba(141,198,63,0.42);
      color: #E4E4E7; text-decoration: none;
      font-size: 10.5px; font-weight: 500;
      transition: border-color 0.15s ease, background 0.15s ease;
    }
    .attr-pill:hover { border-color: #B8FF57; background: #1C1C24; }
    .attr-dot {
      width: 6px; height: 6px; border-radius: 999px;
      background: #8DC63F; box-shadow: 0 0 7px rgba(141,198,63,0.8);
    }
    .attr-pill strong { color: #B8FF57; font-weight: 700; }
  `;

  function triggerMoneyBurst() {
    const burst = shadow.getElementById('spree-burst-stage');
    if (!burst) return;
    burst.innerHTML = '';
    const svgs = [BILL_LIME_SVG, BILL_WHITE_SVG, BILL_DARK_SVG];
    for (let i = 0; i < 14; i += 1) {
      const el = document.createElement('span');
      el.className = 'burst-bill';
      const spread = (i / 13) * 2 - 1; // -1 to +1 fan
      const dx = Math.round(spread * 145 + (Math.random() * 24 - 12));
      const dy = Math.round(-68 - Math.random() * 58);
      const rz = Math.round(spread * 52 + (Math.random() * 30 - 15));
      const delay = (i * 0.032).toFixed(3);
      const dur = (1.05 + Math.random() * 0.35).toFixed(2);
      el.style.setProperty('--dx', `${dx}px`);
      el.style.setProperty('--dy', `${dy}px`);
      el.style.setProperty('--rz', `${rz}deg`);
      el.style.setProperty('--delay', `${delay}s`);
      el.style.setProperty('--dur', `${dur}s`);
      el.innerHTML = svgs[i % svgs.length];
      burst.appendChild(el);
    }
    window.setTimeout(() => {
      if (burst) burst.innerHTML = '';
    }, 1750);
  }

  function formatNairaParts(amount: number): { whole: string; dec: string } {
    const fixed = amount.toFixed(2);
    const [w, d] = fixed.split('.');
    return { whole: Number(w).toLocaleString(), dec: d === '00' ? '' : `.${d}` };
  }

  function renderPill() {
    const parts = formatNairaParts(active.ngnAmount);
    shadow.innerHTML = `
      <style>${styles}</style>
      <div class="pill-wrap">
        <button class="pill" id="open-spree">
          ${SPREE_SVG_MARK}
          <span class="pill-copy">
            <span class="pill-eyebrow">PAY WITH <span class="pill-eyebrow-brand">SPREE</span></span>
            <span class="pill-amount-row">
              <span class="pill-curr">₦</span>
              <span class="pill-num">${parts.whole}${parts.dec}</span>
            </span>
          </span>
          <span class="pill-arrow" aria-hidden="true">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round">
              <path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>
            </svg>
          </span>
        </button>
        <div class="money-stage" aria-hidden="true">
          ${buildContinuousMoneySprayHtml(false)}
        </div>
      </div>
    `;
    shadow.getElementById('open-spree')?.addEventListener('click', () => {
      isOpen = true;
      void openDrawer();
    });
  }

  updateOverlayTarget = (next) => {
    const changed =
      next.accountNumber !== active.accountNumber ||
      next.ngnAmount !== active.ngnAmount ||
      next.bankName !== active.bankName;
    active = next;
    mountedActive = next;
    if (changed && !isOpen) renderPill();
  };

  async function openDrawer() {
    const fresh = detectNigerianTransferModal();
    if (fresh) {
      active = fresh;
      mountedActive = fresh;
    }

    shadow.innerHTML = `
      <style>${styles}</style>
      <div class="drawer-wrap">
        <div class="money-stage-modal" aria-hidden="true">
          ${buildContinuousMoneySprayHtml(true)}
        </div>
        <div class="burst-stage" id="spree-burst-stage" aria-hidden="true"></div>
        <div class="drawer">
          <div class="header">
            <div class="brand">${SPREE_BLACK_CIRCLE_MARK}<span class="brand-word">SPREE</span><span class="tag">1-Tap</span></div>
            <button class="close" id="close-spree">&times;</button>
          </div>
          <div class="body" id="spree-body">
            <div class="muted">Loading checkout...</div>
          </div>
        </div>
      </div>
    `;
    shadow.getElementById('close-spree')?.addEventListener('click', () => {
      isOpen = false;
      renderPill();
    });

    const body = shadow.getElementById('spree-body')!;
    try {
      const [settings, quote, lookup] = await Promise.all([
        sendBgMessage<{ apiUrl: string; userId: string; hasAuth?: boolean }>({
          type: 'SPREE_GET_SETTINGS',
        }),
        sendBgMessage<{
          usdEquivalent: number;
          feeBps?: number;
          feeNgn?: number;
          feeUsd?: number;
          totalNgnWithFee?: number;
          totalUsdWithFee?: number;
          ngnPerUsdRate: number;
          assets: { SOL: { cryptoAmount: number } };
        }>({
          type: 'SPREE_API_FETCH',
          path: `/api/market/quote?amount=${active.ngnAmount}&currency=NGN`,
        }),
        sendBgMessage<{
          accountName: string;
          bankName: string;
          bankCode: string;
          accountNumber: string;
        }>({
          type: 'SPREE_API_FETCH',
          path: '/api/transfers/lookup',
          method: 'POST',
          body: {
            accountNumber: active.accountNumber,
            bankCode: active.bankCode,
            merchantHint: active.merchantName,
          },
        }),
      ]);

      const parts = formatNairaParts(active.ngnAmount);

      if (!settings.userId || !settings.hasAuth) {
        body.innerHTML = `
          <div class="hero-card">
            <div class="merchant-pill">
              <span class="merchant-dot"></span>
              <span class="merchant-name">${lookup.accountName}</span>
            </div>
            <div class="amount-block">
              <span class="amount-label">Checkout Total</span>
              <div class="hero-amount">
                <span class="hero-curr">₦</span>
                <span class="hero-num">${parts.whole}</span>
                <span class="hero-dec">${parts.dec || '.00'}</span>
              </div>
            </div>
          </div>
          <div class="status status-warn">
            Open <strong>Spree</strong> in Chrome to sign up &amp; pay.
          </div>
          <div class="attr"><a class="attr-pill" href="https://www.coingecko.com/en/api" target="_blank"><span class="attr-dot"></span><span>Data provided by <strong>CoinGecko</strong> ↗</span></a></div>
        `;
        return;
      }

      const accData = await sendBgMessage<{
        account: { availableBalanceUsd: number; fullName: string };
      }>({
        type: 'SPREE_API_FETCH',
        path: `/api/account/${encodeURIComponent(settings.userId)}`,
      });

      const availableNgn = Math.round(accData.account.availableBalanceUsd * quote.ngnPerUsdRate);
      const feeNgn = Math.round(quote.feeNgn ?? Math.max(1, active.ngnAmount * 0.01));
      const totalNgnWithFee = Math.round(quote.totalNgnWithFee ?? active.ngnAmount + feeNgn);
      const totalUsdRequired =
        quote.totalUsdWithFee ?? Math.round((quote.usdEquivalent * 1.01) * 100) / 100;
      const isBelowMin = active.ngnAmount < 500;
      const hasBalance = accData.account.availableBalanceUsd >= totalUsdRequired;

      body.innerHTML = `
        <div class="hero-card">
          <div class="merchant-pill">
            <span class="merchant-dot"></span>
            <span class="merchant-name">${lookup.accountName}</span>
          </div>
          <div class="amount-block">
            <span class="amount-label">Merchant Receives</span>
            <div class="hero-amount">
              <span class="hero-curr">₦</span>
              <span class="hero-num">${parts.whole}</span>
              <span class="hero-dec">${parts.dec || '.00'}</span>
            </div>
            <div style="margin-top:6px;font-size:11px;color:#A1A1AA;font-family:'IBM Plex Mono',monospace;">
              + 1% fee (₦${feeNgn.toLocaleString()}) · Total ₦${totalNgnWithFee.toLocaleString()}
            </div>
          </div>
        </div>
        <div class="balance-strip">
          <span class="balance-label">Spree Balance</span>
          <span class="balance-val ${hasBalance ? 'ok' : 'low'}">
            <span class="balance-dot ${hasBalance ? 'ok' : 'low'}"></span>
            ₦${availableNgn.toLocaleString()}
          </span>
        </div>
        ${isBelowMin ? '<div class="status status-err">Min transaction is ₦500.</div>' : !hasBalance ? `<div class="status status-err">Balance too low (need ₦${totalNgnWithFee.toLocaleString()} incl. 1% fee).</div>` : ''}
        <div id="spree-feedback"></div>
        <button class="btn btn-primary" id="spree-send-transfer" ${isBelowMin || !hasBalance ? 'disabled' : ''}>
          ${
            isBelowMin
              ? 'Min ₦500'
              : !hasBalance
                ? 'Balance Too Low'
                : `<span>Pay ₦${parts.whole}${parts.dec}</span><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m13 6 6 6-6 6"/></svg>`
          }
        </button>
        <div class="attr"><a class="attr-pill" href="https://www.coingecko.com/en/api" target="_blank"><span class="attr-dot"></span><span>Data provided by <strong>CoinGecko</strong> ↗</span></a></div>
      `;

      shadow.getElementById('spree-send-transfer')?.addEventListener('click', async () => {
        const btn = shadow.getElementById('spree-send-transfer') as HTMLButtonElement;
        const feedback = shadow.getElementById('spree-feedback')!;
        btn.disabled = true;
        btn.textContent = 'Paying...';
        triggerMoneyBurst();

        try {
          const res = await sendBgMessage<{
            transfer: { id: string; status: string; nombaTxRef: string; failureReason: string | null };
            message: string;
          }>({
            type: 'SPREE_API_FETCH',
            path: '/api/transfers/send',
            method: 'POST',
            body: {
              userId: settings.userId,
              merchantName: active.merchantName,
              merchantUrl: active.merchantUrl,
              channel: active.channel,
              bankCode: lookup.bankCode,
              accountNumber: lookup.accountNumber,
              ngnAmount: active.ngnAmount,
              simulatePending: active.simulatePending,
            },
          });

          window.dispatchEvent(
            new CustomEvent('spree:transfer-result', {
              detail: {
                transferId: res.transfer.id,
                status: res.transfer.status,
                nombaTxRef: res.transfer.nombaTxRef,
                message: res.message,
              },
            })
          );

          if (res.transfer.status === 'TRANSFER_SUCCESS') {
            triggerMoneyBurst();
            const autoClick = tryAutoClickMerchantConfirmButton();
            feedback.innerHTML = `<div class="status status-ok"><strong>Paid!</strong> ${
              autoClick.clicked ? 'Order confirmed.' : 'Sent to merchant.'
            }</div>`;
            btn.textContent = 'Paid ✓';
          } else if (res.transfer.status === 'TRANSFER_PENDING') {
            feedback.innerHTML = `<div class="status status-warn"><strong>Sending ₦${active.ngnAmount.toLocaleString()}...</strong> Auto-confirming shortly.</div>`;
            let attempts = 0;
            const pollTimer = window.setInterval(async () => {
              attempts += 1;
              if (attempts > 22) {
                window.clearInterval(pollTimer);
                return;
              }
              try {
                const synced = await sendBgMessage<{
                  transfer?: { status: string; nombaTxRef: string; failureReason: string | null };
                }>({
                  type: 'SPREE_API_FETCH',
                  path: `/api/transfers/${encodeURIComponent(res.transfer.id)}`,
                });
                const st = synced.transfer?.status;
                if (st === 'TRANSFER_SUCCESS') {
                  window.clearInterval(pollTimer);
                  triggerMoneyBurst();
                  const autoClick = tryAutoClickMerchantConfirmButton();
                  window.dispatchEvent(
                    new CustomEvent('spree:transfer-result', {
                      detail: {
                        transferId: res.transfer.id,
                        status: 'TRANSFER_SUCCESS',
                        nombaTxRef: res.transfer.nombaTxRef,
                        message: 'Paid!',
                      },
                    })
                  );
                  feedback.innerHTML = `<div class="status status-ok"><strong>Paid!</strong> ${
                    autoClick.clicked ? 'Order confirmed.' : 'Sent to merchant.'
                  }</div>`;
                  btn.textContent = 'Paid ✓';
                } else if (
                  st === 'FUNDS_RELEASED' ||
                  st === 'TRANSFER_REFUNDED' ||
                  st === 'TRANSFER_FAILED'
                ) {
                  window.clearInterval(pollTimer);
                  feedback.innerHTML = `<div class="status status-err"><strong>Refunded automatically:</strong> ${
                    synced.transfer?.failureReason || 'Your Spree balance was restored in full.'
                  }</div>`;
                  btn.disabled = false;
                  btn.textContent = `Retry ₦${active.ngnAmount.toLocaleString()} with Spree`;
                }
              } catch {
                // Keep polling quietly
              }
            }, 4000);
          } else {
            feedback.innerHTML = `<div class="status status-err"><strong>Refunded automatically:</strong> ${res.transfer.failureReason || res.message}</div>`;
            btn.disabled = false;
            btn.textContent = `Retry ₦${active.ngnAmount.toLocaleString()} with Spree`;
          }
        } catch (err) {
          feedback.innerHTML = `<div class="status status-err">${err instanceof Error ? err.message : 'Unable to send payment'}</div>`;
          btn.disabled = false;
          btn.textContent = `Pay ₦${active.ngnAmount.toLocaleString()} with Spree`;
        }
      });
    } catch (err) {
      body.innerHTML = `<div class="status status-err">${err instanceof Error ? err.message : 'Could not reach Spree.'}</div>`;
    }
  }

  chrome.runtime.sendMessage({ type: 'SPREE_TRANSFER_DETECTED' });
  renderPill();
}

chrome.runtime.onMessage.addListener((msg: { type?: string }, _sender, sendResponse) => {
  if (msg?.type === 'SPREE_SCAN_PAGE') {
    const found = detectNigerianTransferModal() ?? mountedActive;
    if (found) {
      mountSpreeTransferOverlay(found);
      sendResponse({ ok: true, detected: found });
      return false;
    }
  }
  return false;
});

let scanDebounce: number | null = null;
function scheduleScan() {
  if (scanDebounce !== null) return;
  scanDebounce = window.setTimeout(() => {
    scanDebounce = null;
    const found = detectNigerianTransferModal();
    if (found) mountSpreeTransferOverlay(found);
  }, 450);
}

scheduleScan();
const bodyObserver = new MutationObserver(() => scheduleScan());
if (document.body) {
  bodyObserver.observe(document.body, { childList: true, subtree: true, characterData: true });
}
