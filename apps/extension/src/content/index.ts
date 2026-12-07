/**
 * Spree MV3 Content Script — IRL Nigerian Bank Transfer Checkout Detector
 * Runs in both top-level pages AND cross-origin checkout iframes (`all_frames: true`):
 * - Paystack Inline / Standard (checkout.paystack.com, standard.paystack.co, paystack.shop)
 * - Flutterwave Inline / Checkout (checkout.flutterwave.com, checkout-v2.dev-flutterwave.com)
 * - Korapay Checkout (checkout.korapay.com)
 * - Monnify, Squad, Selar, Bumpa, and any Nigerian store displaying a Bank Transfer modal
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
      if (Number.isFinite(value) && value >= 50 && value <= 50_000_000) {
        return value;
      }
    }
  }
  return null;
}

function extractNubanAccount(text: string): string | null {
  // Prefer 10-digit account numbers appearing near account/transfer wording
  const contextual = text.match(
    /(?:account\s*(?:number|no\.?)?|nuban|transfer\s*to)[\s:#-]{0,30}(\d{10})\b/i
  );
  if (contextual?.[1]) return contextual[1];

  // Fallback: standalone 10-digit number (excluding phone numbers starting with 080/081/090/091/070)
  const matches = text.match(/\b(\d{10})\b/g) ?? [];
  for (const candidate of matches) {
    if (!/^(?:070|080|081|090|091|234)/.test(candidate)) {
      return candidate;
    }
  }
  return null;
}

function detectNigerianTransferModal(): DetectedNigerianTransfer | null {
  // Adapter 1: Structured Spree demo store / partner checkout attributes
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

  // Adapter 2: Live IRL Nigerian gateways & checkout modals (works inside iframes too!)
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
      : host.replace(/^(?:www\.|checkout\.|standard\.)/, '')) || 'Nigerian Store';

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
    'position:fixed;bottom:20px;right:20px;z-index:2147483647;font-family:Inter,system-ui,-apple-system,sans-serif;';
  document.body.appendChild(host);

  const shadow = host.attachShadow({ mode: 'open' });
  let isOpen = false;
  let active = initial;

  const styles = `
    * { box-sizing: border-box; margin: 0; padding: 0; }
    .pill {
      display: flex; align-items: center; gap: 10px;
      background: #111827; color: #FFFFFF; border: 1px solid rgba(255,255,255,0.16);
      padding: 11px 16px; border-radius: 999px; cursor: pointer;
      box-shadow: 0 14px 35px rgba(17,24,39,0.35); font-size: 13px; font-weight: 600;
      transition: transform 0.15s ease, background 0.15s ease;
    }
    .pill:hover { transform: translateY(-2px); background: #0F766E; }
    .dot { width: 9px; height: 9px; border-radius: 50%; background: #2DD4BF; }
    .drawer {
      width: 368px; max-width: calc(100vw - 24px); background: #FFFFFF; color: #171717;
      border-radius: 20px; border: 1px solid #E5E7EB;
      box-shadow: 0 24px 60px rgba(15,23,42,0.28); overflow: hidden;
    }
    .header {
      background: #111827; color: #FFFFFF; padding: 14px 16px;
      display: flex; justify-content: space-between; align-items: center;
    }
    .brand { font-size: 14px; font-weight: 700; display:flex; align-items:center; gap:8px; }
    .close { background: transparent; border: none; color: #9CA3AF; cursor: pointer; font-size: 18px; }
    .body { padding: 16px; display: flex; flex-direction: column; gap: 11px; font-size: 13px; }
    .card { background: #F8F7F4; border: 1px solid #ECEAE4; border-radius: 14px; padding: 11px 13px; }
    .row { display: flex; justify-content: space-between; align-items: center; margin-top: 6px; gap: 8px; }
    .row:first-child { margin-top: 0; }
    .muted { color: #6B7280; font-size: 12px; }
    .strong { font-weight: 700; font-variant-numeric: tabular-nums; text-align: right; }
    .mono { font-family: ui-monospace, SFMono-Regular, monospace; }
    .btn {
      width: 100%; border: none; border-radius: 12px; padding: 11px 14px;
      font-size: 13px; font-weight: 600; cursor: pointer;
    }
    .btn-primary { background: #0F766E; color: #FFFFFF; }
    .btn-primary:hover { background: #115E59; }
    .btn-primary:disabled { opacity: 0.5; cursor: not-allowed; }
    .status { padding: 10px 12px; border-radius: 12px; font-size: 12px; line-height: 1.45; }
    .status-ok { background: #ECFDF5; color: #065F46; border: 1px solid #A7F3D0; }
    .status-err { background: #FEF2F2; color: #991B1B; border: 1px solid #FECACA; }
    .status-warn { background: #FFFBEB; color: #92400E; border: 1px solid #FDE68A; }
    .attr { font-size: 11px; color: #6B7280; text-align: center; }
    .attr a { color: #0F766E; text-decoration: none; font-weight: 600; }
  `;

  function renderPill() {
    shadow.innerHTML = `
      <style>${styles}</style>
      <button class="pill" id="open-spree">
        <span class="dot"></span>
        <span>Pay ₦${active.ngnAmount.toLocaleString()} with Spree</span>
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
          <div class="brand"><span class="dot"></span> Spree Bank Transfer</div>
          <button class="close" id="close-spree">&times;</button>
        </div>
        <div class="body" id="spree-body">
          <div class="muted">Verifying ${active.bankName} (${active.accountNumber}) via Nomba &amp; fetching live CoinGecko NGN rate...</div>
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
            <div class="row"><span class="muted">Detected Gateway</span><span class="strong">${active.channel.toUpperCase()}</span></div>
            <div class="row"><span class="muted">Verified Account</span><span class="strong">${lookup.accountName}</span></div>
            <div class="row"><span class="muted">Bank &amp; NUBAN</span><span class="strong mono">${lookup.bankName} · ${lookup.accountNumber}</span></div>
            <div class="row"><span class="muted">Exact Transfer</span><span class="strong">₦${active.ngnAmount.toLocaleString()}</span></div>
            <div class="row"><span class="muted">Spree USD Cost</span><span class="strong">$${quote.usdEquivalent.toFixed(2)} USD</span></div>
          </div>
          <div class="status status-warn">
            Click the <strong>Spree</strong> icon in Chrome's toolbar and sign up with just your <strong>Name &amp; Email</strong> to pay this checkout in 1 click.
          </div>
          <div class="attr">Data provided by <a href="https://www.coingecko.com/en/api" target="_blank">CoinGecko</a></div>
        `;
        return;
      }

      const accData = await sendBgMessage<{
        account: { availableBalanceUsd: number; fullName: string; nombaProvider: string };
      }>({
        type: 'SPREE_API_FETCH',
        path: `/api/account/${encodeURIComponent(settings.userId)}`,
      });

      const hasBalance = accData.account.availableBalanceUsd >= quote.usdEquivalent;
      const isSim = accData.account.nombaProvider === 'local-nomba-simulator';

      body.innerHTML = `
        <div class="card">
          <div class="row"><span class="muted">Verified Recipient</span><span class="strong">${lookup.accountName}</span></div>
          <div class="row"><span class="muted">Bank &amp; Account</span><span class="strong mono">${lookup.bankName} · ${lookup.accountNumber}</span></div>
          <div class="row"><span class="muted">Exact Transfer</span><span class="strong">₦${active.ngnAmount.toLocaleString()}</span></div>
          <div class="row"><span class="muted">Debited from Spree</span><span class="strong">$${quote.usdEquivalent.toFixed(2)} USD</span></div>
          <div class="row"><span class="muted">Live CoinGecko Rate</span><span class="muted">₦${quote.ngnPerUsdRate.toLocaleString()}/$1 · ~${quote.assets.SOL.cryptoAmount.toFixed(4)} SOL</span></div>
        </div>
        <div class="card">
          <div class="row"><span class="muted">Spree Balance</span><span class="strong">$${accData.account.availableBalanceUsd.toFixed(2)}</span></div>
          <div class="row"><span class="muted">Payout Rail</span><span class="strong">${isSim ? 'Nomba Simulator (Test)' : accData.account.nombaProvider}</span></div>
        </div>
        <div id="spree-feedback"></div>
        <button class="btn btn-primary" id="spree-send-transfer" ${!hasBalance ? 'disabled' : ''}>
          ${!hasBalance ? 'Deposit Crypto in Spree Popup First' : `Send ₦${active.ngnAmount.toLocaleString()} via Nomba`}
        </button>
        <div class="attr">Data provided by <a href="https://www.coingecko.com/en/api" target="_blank">CoinGecko</a></div>
      `;

      shadow.getElementById('spree-send-transfer')?.addEventListener('click', async () => {
        const btn = shadow.getElementById('spree-send-transfer') as HTMLButtonElement;
        const feedback = shadow.getElementById('spree-feedback')!;
        btn.disabled = true;
        btn.textContent = 'Sending NIP Transfer via Nomba...';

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
            feedback.innerHTML = `<div class="status status-ok"><strong>Transfer Sent!</strong> ₦${active.ngnAmount.toLocaleString()} settled (${res.transfer.nombaTxRef}). ${
              autoClick.clicked
                ? `Auto-clicked <em>"${autoClick.label}"</em> hands-free!`
                : 'Click <em>"I\'ve sent the money"</em> on the checkout.'
            }</div>`;
          } else if (res.transfer.status === 'TRANSFER_PENDING') {
            feedback.innerHTML = `<div class="status status-warn"><strong>Transfer Processing</strong> (${res.transfer.nombaTxRef}). Watching for Naira settlement to auto-confirm checkout...</div>`;
            // Poll up to 90s for PAJ / Nomba settlement and auto-click merchant confirmation once delivered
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
                        message: 'Naira delivered & checkout auto-confirmed!',
                      },
                    })
                  );
                  feedback.innerHTML = `<div class="status status-ok"><strong>Naira Delivered!</strong> ${
                    autoClick.clicked
                      ? `Auto-clicked <em>"${autoClick.label}"</em> hands-free!`
                      : 'Order confirmed.'
                  }</div>`;
                } else if (st === 'FUNDS_RELEASED' || st === 'TRANSFER_REFUNDED' || st === 'TRANSFER_FAILED') {
                  window.clearInterval(pollTimer);
                  feedback.innerHTML = `<div class="status status-err"><strong>Transfer Refunded!</strong> ${
                    synced.transfer?.failureReason || 'Balance restored automatically.'
                  }</div>`;
                  btn.disabled = false;
                  btn.textContent = `Retry ₦${active.ngnAmount.toLocaleString()} Transfer`;
                }
              } catch {
                // Keep polling silently
              }
            }, 4000);
          } else {
            feedback.innerHTML = `<div class="status status-err"><strong>Transfer Failed — Balance Restored!</strong> ${res.transfer.failureReason || res.message}</div>`;
            btn.disabled = false;
            btn.textContent = `Retry ₦${active.ngnAmount.toLocaleString()} Transfer`;
          }
        } catch (err) {
          feedback.innerHTML = `<div class="status status-err">${err instanceof Error ? err.message : 'Transfer failed'}</div>`;
          btn.disabled = false;
          btn.textContent = `Send ₦${active.ngnAmount.toLocaleString()} via Nomba`;
        }
      });
    } catch (err) {
      body.innerHTML = `<div class="status status-err">${err instanceof Error ? err.message : 'Unable to reach Spree backend (ensure npm run dev is running).'}</div>`;
    }
  }

  chrome.runtime.sendMessage({ type: 'SPREE_TRANSFER_DETECTED' });
  renderPill();
}

// Allow extension popup to request detected bank details from the active tab/iframe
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
    if (found) {
      mountSpreeTransferOverlay(found);
    }
  }, 450);
}

// Run immediately AND keep watching dynamically (for Paystack/Flutterwave modals opened after browsing!)
scheduleScan();
const bodyObserver = new MutationObserver(() => scheduleScan());
if (document.body) {
  bodyObserver.observe(document.body, { childList: true, subtree: true, characterData: true });
}
