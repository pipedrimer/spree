/**
 * Spree MV3 Content Script — Nigerian Bank Transfer Checkout Detector
 * Detects Paystack Transfer, Flutterwave Bank Transfer, Korapay Transfer, Monnify,
 * and Spree demo checkout modals. Extracts Bank Name, 10-digit NUBAN account number,
 * and exact ₦ NGN amount, verifies account name via Nomba, quotes live CoinGecko NGN->USD,
 * and dispatches the instant NIP bank transfer in 1 click.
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

const KNOWN_NIGERIAN_BANKS = [
  'Paystack-Titan',
  'Wema Bank',
  'Providus Bank',
  'Globus Bank',
  'SafeHaven MFB',
  'Sterling Bank',
  'GTBank',
  'Guaranty Trust Bank',
  'Access Bank',
  'Zenith Bank',
  'Moniepoint',
  'OPay',
  'PalmPay',
  'Kuda',
  'UBA',
  'First Bank',
];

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

  // Adapter 2: Live Paystack / Flutterwave / Korapay / Monnify bank transfer modal DOM heuristic
  const text = document.body?.innerText || '';
  const host = window.location.hostname.toLowerCase();
  const isGateway =
    host.includes('paystack') ||
    host.includes('flutterwave') ||
    host.includes('korapay') ||
    host.includes('monnify') ||
    /bank transfer|transfer to|account number/i.test(text);

  if (!isGateway) return null;

  const accMatch = text.match(/\b(\d{10})\b/);
  const ngnMatch = text.match(/(?:₦|NGN)\s*([\d,]+(?:\.\d{1,2})?)/i);
  const matchedBank = KNOWN_NIGERIAN_BANKS.find((b) =>
    text.toLowerCase().includes(b.toLowerCase())
  );

  if (!accMatch || !ngnMatch || !matchedBank) return null;

  const ngnAmount = Number(ngnMatch[1].replace(/,/g, ''));
  if (!Number.isFinite(ngnAmount) || ngnAmount <= 0) return null;

  let channel = 'manual';
  if (host.includes('paystack') || /paystack/i.test(text)) channel = 'paystack';
  else if (host.includes('flutterwave') || /flutterwave/i.test(text)) channel = 'flutterwave';
  else if (host.includes('korapay') || /korapay/i.test(text)) channel = 'korapay';
  else if (host.includes('monnify') || /monnify/i.test(text)) channel = 'monnify';

  return {
    merchantName: window.location.hostname.replace(/^www\./, ''),
    merchantUrl: window.location.href,
    channel,
    bankName: matchedBank,
    bankCode: matchedBank,
    accountNumber: accMatch[1],
    ngnAmount,
    simulatePending: false,
  };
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

function mountSpreeTransferOverlay(initial: DetectedNigerianTransfer) {
  if (document.getElementById('spree-extension-host')) return;

  document.documentElement.setAttribute('data-spree-extension-installed', 'true');
  window.dispatchEvent(new CustomEvent('spree:extension-ready'));

  const host = document.createElement('div');
  host.id = 'spree-extension-host';
  host.style.cssText =
    'position:fixed;bottom:24px;right:24px;z-index:2147483647;font-family:Inter,system-ui,-apple-system,sans-serif;';
  document.body.appendChild(host);

  const shadow = host.attachShadow({ mode: 'open' });
  let isOpen = false;
  let active = initial;

  const styles = `
    * { box-sizing: border-box; margin: 0; padding: 0; }
    .pill {
      display: flex; align-items: center; gap: 10px;
      background: #111827; color: #FFFFFF; border: 1px solid rgba(255,255,255,0.12);
      padding: 12px 18px; border-radius: 999px; cursor: pointer;
      box-shadow: 0 14px 35px rgba(17,24,39,0.28); font-size: 14px; font-weight: 600;
      transition: transform 0.15s ease, background 0.15s ease;
    }
    .pill:hover { transform: translateY(-2px); background: #0F766E; }
    .dot { width: 9px; height: 9px; border-radius: 50%; background: #34D399; }
    .drawer {
      width: 376px; background: #FFFFFF; color: #171717; border-radius: 20px;
      border: 1px solid #E5E7EB; box-shadow: 0 24px 60px rgba(15,23,42,0.24);
      overflow: hidden;
    }
    .header {
      background: #111827; color: #FFFFFF; padding: 16px 18px;
      display: flex; justify-content: space-between; align-items: center;
    }
    .brand { font-size: 15px; font-weight: 700; display:flex; align-items:center; gap:8px; }
    .close { background: transparent; border: none; color: #9CA3AF; cursor: pointer; font-size: 18px; }
    .body { padding: 18px; display: flex; flex-direction: column; gap: 12px; font-size: 13px; }
    .card { background: #F8F7F4; border: 1px solid #ECEAE4; border-radius: 14px; padding: 12px 14px; }
    .row { display: flex; justify-content: space-between; align-items: center; margin-top: 6px; gap: 8px; }
    .row:first-child { margin-top: 0; }
    .muted { color: #6B7280; font-size: 12px; }
    .strong { font-weight: 700; font-variant-numeric: tabular-nums; text-align: right; }
    .mono { font-family: ui-monospace, SFMono-Regular, monospace; }
    .badge { display: inline-block; background: #ECFDF5; color: #065F46; font-size: 11px; font-weight: 600; padding: 3px 8px; border-radius: 999px; }
    .btn {
      width: 100%; border: none; border-radius: 12px; padding: 12px 14px;
      font-size: 14px; font-weight: 600; cursor: pointer;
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

  async function openDrawer() {
    const fresh = detectNigerianTransferModal();
    if (fresh) active = fresh;

    shadow.innerHTML = `
      <style>${styles}</style>
      <div class="drawer">
        <div class="header">
          <div class="brand"><span class="dot"></span> Spree Bank Transfer</div>
          <button class="close" id="close-spree">&times;</button>
        </div>
        <div class="body" id="spree-body">
          <div class="muted">Verifying Nigerian bank account via Nomba &amp; fetching live CoinGecko NGN rate...</div>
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
          estimatedSavingsUsd: number;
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
            Open the <strong>Spree</strong> extension popup and sign up with just your <strong>Name &amp; Email</strong> (no wallet connect, no heavy KYC) to get your Solana deposit wallet and pay this transfer in 1 click.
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

      const hasBalance = accData.account.availableBalanceUsd >= quote.usdEquivalent;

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
          <div class="row"><span class="muted">Sender Name</span><span class="strong">${accData.account.fullName}</span></div>
        </div>
        <div id="spree-feedback"></div>
        <button class="btn btn-primary" id="spree-send-transfer" ${!hasBalance ? 'disabled' : ''}>
          ${!hasBalance ? 'Send Crypto to Deposit Wallet in Popup' : `Send ₦${active.ngnAmount.toLocaleString()} via Nomba`}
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
            feedback.innerHTML = `<div class="status status-ok"><strong>Transfer Sent!</strong> ₦${active.ngnAmount.toLocaleString()} settled via Nomba (${res.transfer.nombaTxRef}). Click <em>"I've sent the money"</em> on the checkout if it hasn't auto-confirmed yet.</div>`;
          } else if (res.transfer.status === 'TRANSFER_PENDING') {
            feedback.innerHTML = `<div class="status status-warn"><strong>Transfer Processing</strong> (${res.transfer.nombaTxRef}). Funds stay safely reserved while awaiting Nomba NIP confirmation webhook.</div>`;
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
      body.innerHTML = `<div class="status status-err">${err instanceof Error ? err.message : 'Unable to reach Spree backend.'}</div>`;
    }
  }

  const observer = new MutationObserver(() => {
    const updated = detectNigerianTransferModal();
    if (updated) {
      active = updated;
      if (!isOpen) renderPill();
    }
  });
  observer.observe(document.body, { attributes: true, subtree: true, childList: true });

  chrome.runtime.sendMessage({ type: 'SPREE_TRANSFER_DETECTED' });
  renderPill();
}

function boot() {
  const detected = detectNigerianTransferModal();
  if (detected) {
    mountSpreeTransferOverlay(detected);
    return;
  }
  const timer = setInterval(() => {
    const found = detectNigerianTransferModal();
    if (found) {
      clearInterval(timer);
      mountSpreeTransferOverlay(found);
    }
  }, 1000);
  setTimeout(() => clearInterval(timer), 15_000);
}

boot();
