import React, { useEffect, useState } from 'react';
import { ArrowLeft, Building2, CheckCircle2, Clock, Copy, ShieldAlert, ShoppingBag } from 'lucide-react';
import { BankTransferRecord, PaymentChannel } from '@spree/shared';
import { ActivePaymentTarget, SpreePanel } from './components/SpreePanel';
import { LandingPage } from './components/LandingPage';
import { PrivacyPage } from './components/PrivacyPage';

interface MerchantPreset {
  id: string;
  label: string;
  subtitle: string;
  merchantName: string;
  channel: PaymentChannel;
  bankCode: string;
  bankName: string;
  accountNumber: string;
  ngnAmount: number;
  gatewayBadge: string;
}

const MERCHANT_PRESETS: MerchantPreset[] = [
  {
    id: 'paystack-store',
    label: 'Paystack',
    subtitle: 'Kanso Lagos · Ceramic Pour-Over',
    merchantName: 'Kanso Lagos',
    channel: 'paystack',
    bankCode: '100039',
    bankName: 'Paystack-Titan',
    accountNumber: '0000000201',
    ngnAmount: 48500,
    gatewayBadge: 'Paystack Checkout',
  },
  {
    id: 'flutterwave-store',
    label: 'Flutterwave',
    subtitle: 'Zuri Studio · Linen Overshirt',
    merchantName: 'Zuri Studio Lagos',
    channel: 'flutterwave',
    bankCode: '035',
    bankName: 'Wema Bank',
    accountNumber: '0000000201',
    ngnAmount: 36000,
    gatewayBadge: 'Flutterwave Checkout',
  },
  {
    id: 'korapay-store',
    label: 'Korapay',
    subtitle: 'Verve Tech · Mechanical Keyboard',
    merchantName: 'Verve Tech',
    channel: 'korapay',
    bankCode: '101',
    bankName: 'Providus Bank',
    accountNumber: '0000000201',
    ngnAmount: 72000,
    gatewayBadge: 'Korapay Checkout',
  },
];

function CheckoutDemoPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const [selectedPresetId, setSelectedPresetId] = useState<string>('paystack-store');
  const [extensionDetected, setExtensionDetected] = useState(false);
  const [copiedAccount, setCopiedAccount] = useState(false);

  const [paymentOutcome, setPaymentOutcome] = useState<
    | { kind: 'awaiting' }
    | { kind: 'pending'; ref: string; message: string }
    | { kind: 'paid'; ref: string; message: string }
    | { kind: 'refunded'; ref: string; message: string }
  >({ kind: 'awaiting' });

  const preset = MERCHANT_PRESETS.find((p) => p.id === selectedPresetId) ?? MERCHANT_PRESETS[0];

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
      {/* Minimal Top Bar */}
      <div className="bg-[#09090B] text-zinc-200 border-b border-white/[0.08]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="inline-flex items-center gap-1.5 text-zinc-400 hover:text-[#B8FF57] transition cursor-pointer mr-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
            <span className="spree-wordmark spree-wordmark-split text-[15px]">
              SPREE
            </span>
            <span className="text-zinc-600">|</span>
            <span className="text-zinc-400">Merchant Checkout Playground</span>
          </div>
          <div className="flex items-center gap-3">
            {extensionDetected && (
              <span className="px-2.5 py-0.5 rounded-full bg-[#B8FF57]/15 text-[#B8FF57] border border-[#B8FF57]/30 font-semibold text-[11px]">
                Extension Ready
              </span>
            )}
            <button
              type="button"
              onClick={() => onNavigate('/privacy')}
              className="text-zinc-400 hover:text-white transition text-[11px] cursor-pointer"
            >
              Privacy
            </button>
          </div>
        </div>
      </div>

      {/* Merchant Switcher */}
      <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-6 pb-5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {MERCHANT_PRESETS.map((p) => {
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
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-xs font-bold">{p.label}</span>
                  <span
                    className={`text-xs font-display font-bold tabular-nums ${
                      active ? 'text-[#B8FF57]' : 'text-zinc-500'
                    }`}
                  >
                    ₦{p.ngnAmount.toLocaleString()}
                  </span>
                </div>
                <div
                  className={`text-[11px] mt-1 truncate ${
                    active ? 'text-zinc-400' : 'text-zinc-500'
                  }`}
                >
                  {p.merchantName}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Split: Merchant Checkout + Spree */}
      <main className="max-w-5xl mx-auto px-4 sm:px-6 pb-14 grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
        <section className="lg:col-span-7 bg-white rounded-[28px] border border-stone-200/90 shadow-sm p-6 sm:p-7 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#09090B] text-[#B8FF57] flex items-center justify-center">
                <ShoppingBag className="w-4 h-4" />
              </div>
              <div>
                <div className="font-display text-lg font-bold tracking-tight">
                  {preset.merchantName}
                </div>
                <div className="text-xs text-zinc-500">{preset.subtitle}</div>
              </div>
            </div>
            <span className="text-[11px] font-semibold px-3 py-1 rounded-full bg-stone-100 text-zinc-700">
              {preset.gatewayBadge}
            </span>
          </div>

          <div className="rounded-2xl bg-[#F8F7F4] border border-stone-200 p-5 space-y-4">
            <div className="flex items-center justify-between text-xs text-zinc-500 pb-3 border-b border-stone-200/80">
              <span className="inline-flex items-center gap-1.5 font-semibold text-zinc-800">
                <Building2 className="w-4 h-4 text-zinc-700" />
                Pay with Transfer
              </span>
              <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                <Clock className="w-3.5 h-3.5" /> 29:42
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-zinc-400 font-semibold">
                  Bank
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
                  <span className="font-mono-code text-base font-bold tracking-wider">
                    {activeTarget.accountNumber}
                  </span>
                  <button
                    type="button"
                    onClick={copyAccNumber}
                    className="p-1.5 rounded-lg bg-white border border-stone-200 hover:bg-stone-100 cursor-pointer"
                    title="Copy"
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
                  Total
                </div>
                <div className="font-display text-2xl font-bold tabular-nums mt-0.5">
                  ₦{activeTarget.ngnAmount.toLocaleString()}
                </div>
              </div>
            </div>
          </div>

          {paymentOutcome.kind === 'paid' && (
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
                <span className="font-display text-sm font-bold text-emerald-950">
                  Order Confirmed
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPaymentOutcome({ kind: 'awaiting' })}
                className="rounded-xl bg-[#09090B] text-white px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
              >
                Reset
              </button>
            </div>
          )}

          {paymentOutcome.kind === 'pending' && (
            <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 flex items-center gap-2.5">
              <Clock className="w-5 h-5 text-amber-700 shrink-0" />
              <span className="font-display text-sm font-bold text-amber-950">
                Confirming payment...
              </span>
            </div>
          )}

          {paymentOutcome.kind === 'refunded' && (
            <div className="rounded-2xl bg-sky-50 border border-sky-200 p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <ShieldAlert className="w-5 h-5 text-sky-700 shrink-0" />
                <span className="font-display text-sm font-bold text-sky-950">Refunded</span>
              </div>
              <button
                type="button"
                onClick={() => setPaymentOutcome({ kind: 'awaiting' })}
                className="rounded-xl bg-[#09090B] text-white px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          {paymentOutcome.kind === 'awaiting' && (
            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="text-xs text-zinc-500">Awaiting transfer</span>
              <button
                type="button"
                data-spree-confirm-transfer="true"
                onClick={() =>
                  setPaymentOutcome({
                    kind: 'paid',
                    ref: `CONF_${Date.now().toString().slice(-6)}`,
                    message: 'Paid.',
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

export default function App() {
  const [pathname, setPathname] = useState<string>(() => window.location.pathname || '/');

  useEffect(() => {
    const onPop = () => setPathname(window.location.pathname || '/');
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  function navigate(path: string) {
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    setPathname(path);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const normalized = pathname.replace(/\/+$/, '') || '/';
  if (normalized === '/demo') {
    return <CheckoutDemoPage onNavigate={navigate} />;
  }
  if (normalized === '/privacy' || normalized === '/privacy.html') {
    return <PrivacyPage onNavigate={navigate} />;
  }
  return <LandingPage onNavigate={navigate} />;
}
