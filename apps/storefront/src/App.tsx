import React, { useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Clock,
  Copy,
  ShieldAlert,
  ShoppingBag,
  Store,
  Utensils,
} from 'lucide-react';
import { BankTransferRecord, PaymentChannel } from '@spree/shared';
import { ActivePaymentTarget, SpreePanel } from './components/SpreePanel';

interface PresetPlace {
  id: string;
  label: string;
  subtitle: string;
  merchantName: string;
  channel: PaymentChannel;
  bankCode: string;
  bankName: string;
  accountNumber: string;
  ngnAmount: number;
  kind: 'online-gateway' | 'everyday-place';
  gatewayBadge: string;
}

const NIGERIAN_PRESETS: PresetPlace[] = [
  {
    id: 'paystack-store',
    label: 'Paystack Checkout',
    subtitle: 'Kanso Lagos · Ceramic Pour-Over + Cups',
    merchantName: 'Kanso Lagos',
    channel: 'paystack',
    bankCode: '100039',
    bankName: 'Paystack-Titan',
    accountNumber: '0000000201',
    ngnAmount: 48500,
    kind: 'online-gateway',
    gatewayBadge: 'Paystack Transfer',
  },
  {
    id: 'flutterwave-store',
    label: 'Flutterwave Checkout',
    subtitle: 'Zuri Studio · Linen Overshirt',
    merchantName: 'Zuri Studio Lagos',
    channel: 'flutterwave',
    bankCode: '035',
    bankName: 'Wema Bank',
    accountNumber: '0000000201',
    ngnAmount: 36000,
    kind: 'online-gateway',
    gatewayBadge: 'Flutterwave Transfer',
  },
  {
    id: 'korapay-store',
    label: 'Korapay Checkout',
    subtitle: 'Verve Tech · Mechanical Keyboard',
    merchantName: 'Verve Tech NG',
    channel: 'korapay',
    bankCode: '101',
    bankName: 'Providus Bank',
    accountNumber: '0000000201',
    ngnAmount: 72000,
    kind: 'online-gateway',
    gatewayBadge: 'Korapay Transfer',
  },
  {
    id: 'restaurant',
    label: 'Restaurant',
    subtitle: 'Buka Bistro Lekki · Dinner for 2',
    merchantName: 'Buka Bistro Lekki',
    channel: 'restaurant',
    bankCode: '50515',
    bankName: 'Moniepoint MFB',
    accountNumber: '0000000201',
    ngnAmount: 18500,
    kind: 'everyday-place',
    gatewayBadge: 'Restaurant Transfer',
  },
  {
    id: 'supermarket',
    label: 'Supermarket',
    subtitle: 'Blenco Supermarket VI · Groceries',
    merchantName: 'Blenco Supermarket VI',
    channel: 'supermarket',
    bankCode: '058',
    bankName: 'Guaranty Trust Bank',
    accountNumber: '0000000201',
    ngnAmount: 42800,
    kind: 'everyday-place',
    gatewayBadge: 'Supermarket Transfer',
  },
  {
    id: 'local-shop',
    label: 'Local Shop',
    subtitle: 'Lagos Archive · Sneakers & Cap',
    merchantName: 'Lagos Archive',
    channel: 'shop',
    bankCode: '999992',
    bankName: 'OPay',
    accountNumber: '0000000201',
    ngnAmount: 65000,
    kind: 'everyday-place',
    gatewayBadge: 'Shop Transfer',
  },
];

export default function App() {
  const [selectedPresetId, setSelectedPresetId] = useState<string>('paystack-store');
  const [extensionDetected, setExtensionDetected] = useState(false);
  const [copiedAccount, setCopiedAccount] = useState(false);

  const [paymentOutcome, setPaymentOutcome] = useState<
    | { kind: 'awaiting' }
    | { kind: 'pending'; ref: string; message: string }
    | { kind: 'paid'; ref: string; message: string }
    | { kind: 'refunded'; ref: string; message: string }
  >({ kind: 'awaiting' });

  const preset = NIGERIAN_PRESETS.find((p) => p.id === selectedPresetId) ?? NIGERIAN_PRESETS[0];

  const activeTarget: ActivePaymentTarget = {
    merchantName: preset.merchantName,
    channel: preset.channel,
    bankCode: preset.bankCode,
    bankName: preset.bankName,
    accountNumber: preset.accountNumber,
    ngnAmount: preset.ngnAmount,
    simulatePending: false,
  };

  useEffect(() => {
    const check = () => {
      if (document.documentElement.getAttribute('data-spree-extension-installed') === 'true') {
        setExtensionDetected(true);
      }
    };
    check();
    const onReady = () => setExtensionDetected(true);
    const onExtResult = (ev: Event) => {
      const detail = (
        ev as CustomEvent<{
          transferId: string;
          status: BankTransferRecord['status'];
          nombaTxRef: string;
          message: string;
        }>
      ).detail;
      if (detail) handleTransferOutcome(detail);
    };

    window.addEventListener('spree:extension-ready', onReady);
    window.addEventListener('spree:transfer-result', onExtResult);
    return () => {
      window.removeEventListener('spree:extension-ready', onReady);
      window.removeEventListener('spree:transfer-result', onExtResult);
    };
  }, []);

  function handleTransferOutcome(payload: {
    transferId: string;
    status: BankTransferRecord['status'];
    nombaTxRef: string;
    message: string;
  }) {
    if (payload.status === 'TRANSFER_SUCCESS') {
      setPaymentOutcome({ kind: 'paid', ref: payload.nombaTxRef, message: payload.message });
    } else if (payload.status === 'TRANSFER_PENDING') {
      setPaymentOutcome({ kind: 'pending', ref: payload.nombaTxRef, message: payload.message });
    } else {
      setPaymentOutcome({ kind: 'refunded', ref: payload.nombaTxRef, message: payload.message });
    }
  }

  function copyAccNumber() {
    void navigator.clipboard.writeText(activeTarget.accountNumber);
    setCopiedAccount(true);
    setTimeout(() => setCopiedAccount(false), 1500);
  }

  return (
    <div
      className="min-h-screen bg-[#F4F3EF] text-[#09090B]"
      data-spree-transfer-checkout="true"
      data-spree-merchant={activeTarget.merchantName}
      data-spree-channel={activeTarget.channel}
      data-spree-bank-name={activeTarget.bankName}
      data-spree-bank-code={activeTarget.bankCode}
      data-spree-account-number={activeTarget.accountNumber}
      data-spree-amount-ngn={String(activeTarget.ngnAmount)}
      data-spree-simulate-pending="false"
    >
      {/* Clean Top Brand Strip */}
      <div className="bg-[#09090B] text-zinc-200 border-b border-white/[0.08]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5">
            <span className="font-display text-sm font-bold tracking-tight text-white">
              spree<span className="text-[#B8FF57]">.</span>
            </span>
            <span className="text-zinc-500">|</span>
            <span className="text-zinc-400">
              Live interactive checkout playground — test any Nigerian store with Spree
            </span>
          </div>
          <div className="flex items-center gap-2">
            {extensionDetected && (
              <span className="px-2.5 py-1 rounded-full bg-[#B8FF57]/15 text-[#B8FF57] border border-[#B8FF57]/30 font-semibold text-[11px]">
                Spree Extension Connected
              </span>
            )}
            <a
              href="/privacy.html"
              className="text-zinc-400 hover:text-white transition text-[11px]"
            >
              Privacy
            </a>
          </div>
        </div>
      </div>

      {/* Merchant Header */}
      <header className="max-w-6xl mx-auto px-4 sm:px-6 py-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-[#09090B] text-[#B8FF57] flex items-center justify-center shadow-sm">
            {preset.channel === 'restaurant' ? (
              <Utensils className="w-4 h-4" />
            ) : preset.kind === 'everyday-place' ? (
              <Store className="w-4 h-4" />
            ) : (
              <ShoppingBag className="w-4 h-4" />
            )}
          </div>
          <div>
            <div className="font-display text-lg font-bold tracking-tight">
              {preset.merchantName}
            </div>
            <div className="text-xs text-zinc-500">
              {preset.subtitle} · Standard Naira Bank Transfer Checkout
            </div>
          </div>
        </div>

        <span className="text-xs font-semibold px-3.5 py-1.5 rounded-full bg-white border border-stone-200 text-zinc-700 shadow-xs">
          {preset.gatewayBadge}
        </span>
      </header>

      {/* Store & Everyday Place Switcher */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 mb-6">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {NIGERIAN_PRESETS.map((p) => {
            const active = selectedPresetId === p.id;
            return (
              <button
                key={p.id}
                onClick={() => {
                  setSelectedPresetId(p.id);
                  setPaymentOutcome({ kind: 'awaiting' });
                }}
                className={`rounded-2xl border p-3.5 text-left transition cursor-pointer ${
                  active
                    ? 'bg-[#09090B] text-white border-[#09090B] shadow-md'
                    : 'bg-white text-zinc-900 border-stone-200/90 hover:border-zinc-400'
                }`}
              >
                <div className="font-display text-xs font-bold">{p.label}</div>
                <div
                  className={`text-[11px] mt-1 tabular-nums ${
                    active ? 'text-[#B8FF57]' : 'text-zinc-500'
                  }`}
                >
                  ₦{p.ngnAmount.toLocaleString()}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Split: Merchant Checkout (Left) + Obsidian Spree Extension (Right) */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 pb-16 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <section className="lg:col-span-7 bg-white rounded-[28px] border border-stone-200/90 shadow-sm p-6 sm:p-8 space-y-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <span className="inline-block text-[11px] font-bold uppercase tracking-wider text-zinc-700 bg-stone-100 px-2.5 py-1 rounded-full mb-2.5">
                Pay with Bank Transfer
              </span>
              <h1 className="font-display text-2xl font-bold tracking-tight">
                Transfer ₦{preset.ngnAmount.toLocaleString()} to {preset.merchantName}
              </h1>
              <p className="text-xs text-zinc-500 mt-1.5 leading-relaxed">
                This merchant only accepts ordinary Nigerian bank transfers — zero crypto setup. Pay
                it in one click with Spree on the right.
              </p>
            </div>
            <div className="text-right shrink-0">
              <div className="text-[11px] text-zinc-500">Exact Total</div>
              <div className="font-display text-2xl font-bold tabular-nums">
                ₦{preset.ngnAmount.toLocaleString()}
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-[#F8F7F4] border border-stone-200 p-5 space-y-4">
            <div className="flex items-center justify-between text-xs text-zinc-500 pb-3 border-b border-stone-200/80">
              <span className="inline-flex items-center gap-1.5 font-semibold text-zinc-800">
                <Building2 className="w-4 h-4 text-zinc-700" />
                {preset.gatewayBadge} Details
              </span>
              <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                <Clock className="w-3.5 h-3.5" />
                {preset.kind === 'online-gateway' ? 'Expires in 29:42' : 'Shop Account'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-zinc-400 font-semibold">
                  Bank Name
                </div>
                <div className="font-display text-base font-bold mt-0.5">
                  {activeTarget.bankName}
                </div>
              </div>

              <div>
                <div className="text-[11px] uppercase tracking-wider text-zinc-400 font-semibold">
                  Account Number
                </div>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="font-mono-code text-lg font-bold tracking-wider">
                    {activeTarget.accountNumber}
                  </span>
                  <button
                    type="button"
                    onClick={copyAccNumber}
                    className="p-1.5 rounded-lg bg-white border border-stone-200 hover:bg-stone-100 cursor-pointer"
                    title="Copy account number"
                  >
                    <Copy className="w-3.5 h-3.5 text-zinc-600" />
                  </button>
                  {copiedAccount && (
                    <span className="text-[11px] font-semibold text-emerald-700">Copied</span>
                  )}
                </div>
              </div>

              <div className="sm:col-span-2">
                <div className="text-[11px] uppercase tracking-wider text-zinc-400 font-semibold">
                  Exact Amount
                </div>
                <div className="font-display text-xl font-bold tabular-nums mt-0.5">
                  ₦{activeTarget.ngnAmount.toLocaleString()}.00
                </div>
              </div>
            </div>
          </div>

          {paymentOutcome.kind === 'paid' && (
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-5 space-y-2.5">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                <div>
                  <div className="font-display text-sm font-bold text-emerald-950">
                    Payment Confirmed by {preset.merchantName}
                  </div>
                  <p className="text-xs text-emerald-900/90 mt-1 leading-relaxed">
                    ₦{activeTarget.ngnAmount.toLocaleString()} received via bank transfer. Your
                    order is confirmed!
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPaymentOutcome({ kind: 'awaiting' })}
                className="rounded-xl bg-[#09090B] text-white px-4 py-2 text-xs font-semibold hover:bg-zinc-800 cursor-pointer"
              >
                New Checkout
              </button>
            </div>
          )}

          {paymentOutcome.kind === 'pending' && (
            <div className="rounded-2xl bg-amber-50 border border-amber-200 p-5 flex items-start gap-3">
              <Clock className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <div className="font-display text-sm font-bold text-amber-950">
                  Confirming Transfer...
                </div>
                <p className="text-xs text-amber-900/90 mt-1 leading-relaxed">
                  {paymentOutcome.message}
                </p>
              </div>
            </div>
          )}

          {paymentOutcome.kind === 'refunded' && (
            <div className="rounded-2xl bg-sky-50 border border-sky-200 p-5 space-y-2.5">
              <div className="flex items-start gap-3">
                <ShieldAlert className="w-5 h-5 text-sky-700 shrink-0 mt-0.5" />
                <div>
                  <div className="font-display text-sm font-bold text-sky-950">
                    Automatically Refunded by Spree
                  </div>
                  <p className="text-xs text-sky-900/90 mt-1 leading-relaxed">
                    {paymentOutcome.message}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPaymentOutcome({ kind: 'awaiting' })}
                className="rounded-xl bg-[#09090B] text-white px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                Try Again
              </button>
            </div>
          )}

          {paymentOutcome.kind === 'awaiting' && (
            <div className="rounded-2xl border border-dashed border-stone-300 p-4 text-xs text-zinc-500 flex flex-wrap items-center justify-between gap-3">
              <span>
                Waiting for <strong>₦{activeTarget.ngnAmount.toLocaleString()}</strong> to{' '}
                <strong>{activeTarget.bankName}</strong>...
              </span>
              <button
                type="button"
                data-spree-confirm-transfer="true"
                onClick={() =>
                  setPaymentOutcome({
                    kind: 'paid',
                    ref: `CONF_${Date.now().toString().slice(-6)}`,
                    message: 'Transfer confirmed.',
                  })
                }
                className="rounded-xl bg-[#09090B] text-white px-4 py-2 text-xs font-semibold hover:bg-zinc-800 cursor-pointer"
              >
                I&apos;ve sent the money
              </button>
            </div>
          )}
        </section>

        <div className="lg:col-span-5 lg:sticky lg:top-6">
          <SpreePanel target={activeTarget} onTransferOutcome={handleTransferOutcome} />
        </div>
      </main>
    </div>
  );
}
