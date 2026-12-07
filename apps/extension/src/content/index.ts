/**
 * Spree MV3 Content Script — In-Page Checkout Companion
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
  { label: 'Wema Bank', patterns: [/\bwema\b/i, /\balat\b/i] },
  { label: 'Providus Bank', patterns: [/\bprovidus\b/i] },
  { label: 'Globus Bank', patterns: [/\bglobus\b/i] },
  { label: 'SafeHaven MFB', patterns: [/safe\s*haven/i] },
  { label: 'Sterling Bank', patterns: [/\bsterling\b/i] },
  { label: 'Moniepoint MFB', patterns: [/\bmoniepoint\b/i, /\bmonnify\b/i] },
  { label: 'OPay', patterns: [/\bopay\b/i, /\bpaycom\b/i] },
  { label: 'PalmPay', patterns: [/\bpalmpay\b/i] },
  { label: 'Kuda Bank', patterns: [/\bkuda\b/i] },
  { label: 'Guaranty Trust Bank', patterns: [/guaranty trust/i, /\bgtbank\b/i, /\bgt\s*bank\b/i, /\bgtb\b/i] },
  { label: 'Access Bank', patterns: [/\baccess\s*bank\b/i] },
  { label: 'Zenith Bank', patterns: [/\bzenith\s*bank\b/i] },
  { label: 'United Bank for Africa', patterns: [/\buba\b/i, /united bank for africa/i] },
  { label: 'First Bank of Nigeria', patterns: [/first\s*bank/i] },
  { label: 'Fidelity Bank', patterns: [/\bfidelity\s*bank\b/i] },
  { label: 'Nomba MFB', patterns: [/\bnomba\b/i] },
];

const SPREE_SVG_MARK = `<svg width="20" height="20" viewBox="0 0 64 64" fill="none"><rect width="64" height="64" rx="18" fill="#18181D" stroke="rgba(184,255,87,0.4)" stroke-width="3"/><path d="M45 17H23c-3.3 0-6 2.7-6 6v5.5c0 3.3 2.7 6 6 6h18c1.1 0 2 .9 2 2v4c0 1.1-.9 2-2 2H19v7.5h22c3.3 0 6-2.7 6-6v-5.5c0-3.3-2.7-6-6-6H23c-1.1 0-2-.9-2-2v-4c0-1.1.9-2 2-2h22V17z" fill="#B8FF57"/></svg>`;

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
    /(?:account\s*(?:number|no\.?)?|nuban|transfer\s*to)[\s:#-]{0,30}(\d{10})\b/i
  );
  if (contextual?.[1]) return contextual[1];

  const matches = text.match(/\b(\d{10})\b/g) ?? [];
  for (const candidate of matches) {
    if (!/^(?:070|080|081|090|091|234)/.test(candidate)) return candidate;
  }
  return null;
}

function detectNigerianTransferModal(): DetectedNigerianTransfer | null {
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

  const host = window.location.hostname.toLowerCase();
  const isKnownGatewayHost =
    host.includes('paystack') ||
    host.includes('flutterwave') ||
    host.includes('ravepay') ||
    host.includes('korapay') ||
    host.includes('monnify') ||
    host.includes('squadco') ||
    host.includes('bumpa') ||
    host.includes('selar');

  const hasTransferIntent =
    isKnownGatewayHost ||
    /(?:bank\s*transfer|pay\s*with\s*transfer|transfer\s*exact|account\s*number|i['’]?ve\s*sent\s*the\s*money|i\s*have\s*made\s*this\s*bank\s*transfer)/i.test(
      text
    );

  if (!hasTransferIntent) return null;

  const accountNumber = extractNubanAccount(text);
  const ngnAmount = extractNgnAmount(text);
  const matchedBank = KNOWN_NIGERIAN_BANKS.find((b) => b.patterns.some((p) => p.test(text)));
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
    /(?:i['’]?ve\s*sent\s*the\s*money|i\s*have\s*sent\s*the\s*money|i\s*have\s*made\s*this\s*bank\s*transfer|i['’]?ve\s*made\s*the\s*transfer|confirm\s*transfer|paid\s*via\s*transfer)/i;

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
    'position:fixed;bottom:22px;right:22px;z-index:2147483647;font-family:"Plus Jakarta Sans",Inter,system-ui,-apple-system,sans-serif;';
  document.body.appendChild(host);

  const shadow = host.attachShadow({ mode: 'open' });
  let isOpen = false;
  let active = initial;

  const styles = `
    * { box-sizing: border-box; margin: 0; padding: 0; }
    .pill {
      display: flex; align-items: center; gap: 10px;
      background: #09090B; color: #FFFFFF; border: 1px solid rgba(184,255,87,0.35);
      padding: 10px 18px 10px 12px; border-radius: 999px; cursor: pointer;
      box-shadow: 0 18px 42px rgba(0,0,0,0.45), 0 0 0 1px rgba(255,255,255,0.06) inset;
      font-size: 13px; font-weight: 700; letter-spacing: -0.01em;
      transition: transform 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease;
    }
    .pill:hover {
      transform: translateY(-2px);
      border-color: #B8FF57;
      box-shadow: 0 20px 48px rgba(0,0,0,0.55), 0 0 18px rgba(184,255,87,0.18);
    }
    .pill-amt { color: #B8FF57; font-variant-numeric: tabular-nums; }
    .drawer {
      width: 372px; max-width: calc(100vw - 24px);
      background: #09090B; color: #FAFAFA; border-radius: 24px;
      border: 1px solid rgba(255,255,255,0.12);
      box-shadow: 0 28px 70px rgba(0,0,0,0.6); overflow: hidden;
    }
    .header {
      background: radial-gradient(120% 90% at 90% 0%, rgba(184,255,87,0.14), transparent 60%), #111115;
      padding: 15px 18px; border-bottom: 1px solid rgba(255,255,255,0.08);
      display: flex; justify-content: space-between; align-items: center;
    }
    .brand { font-size: 15px; font-weight: 800; letter-spacing: -0.02em; display:flex; align-items:center; gap:9px; color: #FFFFFF; }
    .tag { font-size: 10px; font-weight: 700; color: #B8FF57; background: rgba(184,255,87,0.12); border: 1px solid rgba(184,255,87,0.25); padding: 2px 7px; border-radius: 999px; }
    .close { background: rgba(255,255,255,0.06); border: none; color: #A1A1AA; cursor: pointer; width: 26px; height: 26px; border-radius: 999px; font-size: 16px; display:flex; align-items:center; justify-content:center; }
    .close:hover { background: rgba(255,255,255,0.14); color: #FFFFFF; }
    .body { padding: 16px 18px 18px; display: flex; flex-direction: column; gap: 12px; font-size: 13px; }
    .card { background: #141419; border: 1px solid rgba(255,255,255,0.08); border-radius: 16px; padding: 12px 14px; }
    .row { display: flex; justify-content: space-between; align-items: center; margin-top: 7px; gap: 10px; }
    .row:first-child { margin-top: 0; }
    .muted { color: #A1A1AA; font-size: 12px; }
    .strong { font-weight: 700; font-variant-numeric: tabular-nums; text-align: right; color: #FFFFFF; }
    .lime { color: #B8FF57; font-weight: 700; }
    .mono { font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, monospace; font-size: 12px; }
    .btn {
      width: 100%; border: none; border-radius: 14px; padding: 13px 16px;
      font-size: 13px; font-weight: 800; letter-spacing: -0.01em; cursor: pointer;
      transition: background 0.15s ease, transform 0.1s ease;
    }
    .btn-primary { background: #B8FF57; color: #09090B; }
    .btn-primary:hover { background: #c8ff7a; }
    .btn-primary:disabled { opacity: 0.4; cursor: not-allowed; }
    .status { padding: 11px 13px; border-radius: 14px; font-size: 12px; line-height: 1.45; }
    .status-ok { background: rgba(16,185,129,0.12); color: #A7F3D0; border: 1px solid rgba(16,185,129,0.28); }
    .status-err { background: rgba(239,68,68,0.12); color: #FECACA; border: 1px solid rgba(239,68,68,0.28); }
    .status-warn { background: rgba(184,255,87,0.1); color: #E4FFA8; border: 1px solid rgba(184,255,87,0.25); }
    .attr { font-size: 11px; color: #71717A; text-align: center; padding-top: 2px; }
    .attr a { color: #A1A1AA; text-decoration: none; font-weight: 600; }
    .attr a:hover { color: #B8FF57; }
  `;

  function renderPill() {
    shadow.innerHTML = `
      <style>${styles}</style>
      <button class="pill" id="open-spree">
        ${SPREE_SVG_MARK}
        <span>Pay <span class="pill-amt">₦${active.ngnAmount.toLocaleString()}</span> with Spree</span>
      </button>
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
      <div class="drawer">
        <div class="header">
          <div class="brand">${SPREE_SVG_MARK} spree <span class="tag">Instant Pay</span></div>
          <button class="close" id="close-spree">&times;</button>
        </div>
        <div class="body" id="spree-body">
          <div class="muted">Verifying checkout details &amp; live conversion rate...</div>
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
        sendBgMessage<{ apiUrl: string; userId: string }>({ type: 'SPREE_GET_SETTINGS' }),
        sendBgMessage<{
          usdEquivalent: number;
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

      if (!settings.userId) {
        body.innerHTML = `
          <div class="card">
            <div class="row"><span class="muted">Verified Store</span><span class="strong">${lookup.accountName}</span></div>
            <div class="row"><span class="muted">Bank Account</span><span class="strong mono">${lookup.bankName} · ${lookup.accountNumber}</span></div>
            <div class="row"><span class="muted">Total Due</span><span class="strong">₦${active.ngnAmount.toLocaleString()}</span></div>
            <div class="row"><span class="muted">Spree Cost</span><span class="lime">$${quote.usdEquivalent.toFixed(2)} USD</span></div>
          </div>
          <div class="status status-warn">
            Click the <strong>Spree</strong> icon in your Chrome toolbar to create your account in 10 seconds and pay this checkout in one tap.
          </div>
          <div class="attr">Data provided by <a href="https://www.coingecko.com/en/api" target="_blank">CoinGecko</a></div>
        `;
        return;
      }

      const accData = await sendBgMessage<{
        account: { availableBalanceUsd: number; fullName: string };
      }>({
        type: 'SPREE_API_FETCH',
        path: `/api/account/${encodeURIComponent(settings.userId)}`,
      });

      const isBelowMin = active.ngnAmount < 500;
      const hasBalance = accData.account.availableBalanceUsd >= quote.usdEquivalent;

      body.innerHTML = `
        <div class="card">
          <div class="row"><span class="muted">Recipient</span><span class="strong">${lookup.accountName}</span></div>
          <div class="row"><span class="muted">Destination</span><span class="strong mono">${lookup.bankName} · ${lookup.accountNumber}</span></div>
          <div class="row"><span class="muted">Exact Naira</span><span class="strong">₦${active.ngnAmount.toLocaleString()}</span></div>
          <div class="row"><span class="muted">You Spend</span><span class="lime">$${quote.usdEquivalent.toFixed(2)} USD</span></div>
          <div class="row"><span class="muted">Live Rate</span><span class="muted">₦${quote.ngnPerUsdRate.toLocaleString()}/$1 · ~${quote.assets.SOL.cryptoAmount.toFixed(4)} SOL</span></div>
        </div>
        <div class="card">
          <div class="row"><span class="muted">Spree Balance</span><span class="strong">$${accData.account.availableBalanceUsd.toFixed(2)}</span></div>
          <div class="row"><span class="muted">Sender Name</span><span class="strong">${accData.account.fullName}</span></div>
        </div>
        ${isBelowMin ? '<div class="status status-err">Minimum transaction amount is ₦500.</div>' : !hasBalance ? '<div class="status status-err">Amount exceeds your available Spree balance.</div>' : ''}
        <div id="spree-feedback"></div>
        <button class="btn btn-primary" id="spree-send-transfer" ${isBelowMin || !hasBalance ? 'disabled' : ''}>
          ${isBelowMin ? 'Minimum Transaction is ₦500' : !hasBalance ? 'Insufficient Spree Balance' : `Pay ₦${active.ngnAmount.toLocaleString()} with Spree`}
        </button>
        <div class="attr">Data provided by <a href="https://www.coingecko.com/en/api" target="_blank">CoinGecko</a></div>
      `;

      shadow.getElementById('spree-send-transfer')?.addEventListener('click', async () => {
        const btn = shadow.getElementById('spree-send-transfer') as HTMLButtonElement;
        const feedback = shadow.getElementById('spree-feedback')!;
        btn.disabled = true;
        btn.textContent = 'Paying with Spree...';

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
            const autoClick = tryAutoClickMerchantConfirmButton();
            feedback.innerHTML = `<div class="status status-ok"><strong>Paid!</strong> ₦${active.ngnAmount.toLocaleString()} delivered. ${
              autoClick.clicked
                ? `Auto-confirmed checkout hands-free!`
                : 'Click <em>"I\'ve sent the money"</em> if checkout hasn\'t updated yet.'
            }</div>`;
            btn.textContent = 'Payment Complete';
          } else if (res.transfer.status === 'TRANSFER_PENDING') {
            feedback.innerHTML = `<div class="status status-warn"><strong>Sending ₦${active.ngnAmount.toLocaleString()}...</strong> Spree will auto-confirm this checkout the second Naira lands.</div>`;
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
                  const autoClick = tryAutoClickMerchantConfirmButton();
                  window.dispatchEvent(
                    new CustomEvent('spree:transfer-result', {
                      detail: {
                        transferId: res.transfer.id,
                        status: 'TRANSFER_SUCCESS',
                        nombaTxRef: res.transfer.nombaTxRef,
                        message: 'Naira delivered & checkout confirmed!',
                      },
                    })
                  );
                  feedback.innerHTML = `<div class="status status-ok"><strong>Delivered!</strong> ${
                    autoClick.clicked ? 'Auto-confirmed checkout hands-free!' : 'Order confirmed.'
                  }</div>`;
                  btn.textContent = 'Payment Complete';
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
