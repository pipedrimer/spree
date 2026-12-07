import React, { useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Clock,
  Copy,
  ShieldAlert,
  ShoppingBag,
  Sparkles,
  Store,
  Utensils,
} from 'lucide-react';
import { BankTransferRecord, PaymentChannel } from '@spree/shared';
import { ActivePaymentTarget, SpreePanel } from './components/SpreePanel';

type DemoScenario = 'success' | 'pending-webhook' | 'failed-refund';

interface PresetPlace {
  id: string;
  label: string;
  subtitle: string;
  merchantName: string;
  channel: PaymentChannel;
  bankCode: string;
  bankName: string;
  normalAccountNumber: string;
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
    normalAccountNumber: '0000000201',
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
    normalAccountNumber: '0000000201',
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
    normalAccountNumber: '0000000201',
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
    normalAccountNumber: '0000000201',
    ngnAmount: 18500,
    kind: 'everyday-place',
    gatewayBadge: 'Restaurant POS Transfer',
  },
  {
    id: 'supermarket',
    label: 'Supermarket',
    subtitle: 'Blenco Supermarket VI · Weekly Groceries',
    merchantName: 'Blenco Supermarket VI',
    channel: 'supermarket',
    bankCode: '058',
    bankName: 'Guaranty Trust Bank',
    normalAccountNumber: '0000000201',
    ngnAmount: 42800,
    kind: 'everyday-place',
    gatewayBadge: 'Supermarket Transfer',
  },
  {
    id: 'local-shop',
    label: 'Local Shop / Vendor',
    subtitle: 'Lagos Archive · Sneakers & Cap',
    merchantName: 'Lagos Archive',
    channel: 'shop',
    bankCode: '999992',
    bankName: 'OPay',
    normalAccountNumber: '0000000201',
    ngnAmount: 65000,
    kind: 'everyday-place',
    gatewayBadge: 'Shop Bank Transfer',
  },
];

export default function App() {
  const [selectedPresetId, setSelectedPresetId] = useState<string>('paystack-store');
  const [scenario, setScenario] = useState<DemoScenario>('success');
  const [extensionDetected, setExtensionDetected] = useState(false);
  const [copiedAccount, setCopiedAccount] = useState(false);

  const [paymentOutcome, setPaymentOutcome] = useState<
    | { kind: 'awaiting' }
    | { kind: 'pending'; ref: string; message: string }
    | { kind: 'paid'; ref: string; message: string }
    | { kind: 'refunded'; ref: string; message: string }
  >({ kind: 'awaiting' });

  const preset = NIGERIAN_PRESETS.find((p) => p.id === selectedPresetId) ?? NIGERIAN_PRESETS[0];

  // Mirrors Nomba's official sandbox test accounts:
  // 0000000201 -> success, 0000000202 -> failed/refund, 0000000203 -> pending webhook
  const activeAccountNumber =
    scenario === 'failed-refund'
      ? '0000000202'
      : scenario === 'pending-webhook'
        ? '0000000203'
        : preset.normalAccountNumber;

  const activeTarget: ActivePaymentTarget = {
    merchantName: preset.merchantName,
    channel: preset.channel,
    bankCode: preset.bankCode,
    bankName: preset.bankName,
    accountNumber: activeAccountNumber,
    ngnAmount: preset.ngnAmount,
    simulatePending: scenario === 'pending-webhook',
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
    void navigator.clipboard.writeText(activeAccountNumber);
    setCopiedAccount(true);
    setTimeout(() => setCopiedAccount(false), 1500);
  }

  return (
    <div
      className="min-h-screen bg-[#F6F5F1] text-[#171717]"
      data-spree-transfer-checkout="true"
      data-spree-merchant={activeTarget.merchantName}
      data-spree-channel={activeTarget.channel}
      data-spree-bank-name={activeTarget.bankName}
      data-spree-bank-code={activeTarget.bankCode}
      data-spree-account-number={activeTarget.accountNumber}
      data-spree-amount-ngn={String(activeTarget.ngnAmount)}
      data-spree-simulate-pending={String(activeTarget.simulatePending)}
    >
      {/* Top Nomba Sandbox / Hackathon Judge Scenario Strip */}
      <div className="bg-neutral-900 text-stone-200 border-b border-white/10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-white">
              <Sparkles className="w-3.5 h-3.5 text-teal-400" />
              Spree Nigeria Interactive Demo
            </span>
            <span className="text-stone-400 hidden md:inline">
              — Pay Paystack, Flutterwave, Korapay, shops, restaurants &amp; supermarkets via Nomba NIP transfer.
            </span>
            {extensionDetected && (
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-semibold text-[11px]">
                Chrome Extension Active
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-stone-400 mr-1">Nomba Test Scenario:</span>
            {[
              { id: 'success', label: 'Instant NIP (0000000201)' },
              { id: 'pending-webhook', label: 'Async Pending Webhook' },
              { id: 'failed-refund', label: 'Failed (0000000202) → Auto-Refund' },
            ].map((s) => (
              <button
                key={s.id}
                onClick={() => {
                  setScenario(s.id as DemoScenario);
                  setPaymentOutcome({ kind: 'awaiting' });
                }}
                className={`px-2.5 py-1 rounded-lg font-medium transition cursor-pointer ${
                  scenario === s.id
                    ? 'bg-teal-600 text-white'
                    : 'bg-white/10 text-stone-300 hover:bg-white/15'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Header */}
      <header className="max-w-6xl mx-auto px-4 sm:px-6 py-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-stone-900 text-[#F6F5F1] flex items-center justify-center">
            {preset.channel === 'restaurant' ? (
              <Utensils className="w-4 h-4" />
            ) : preset.kind === 'everyday-place' ? (
              <Store className="w-4 h-4" />
            ) : (
              <ShoppingBag className="w-4 h-4" />
            )}
          </div>
          <div>
            <div className="text-base font-bold tracking-tight uppercase">
              {preset.merchantName}
            </div>
            <div className="text-xs text-stone-500">
              {preset.subtitle} · Accepts Ordinary Nigerian Bank Transfer Only
            </div>
          </div>
        </div>

        <span className="text-xs font-semibold px-3 py-1.5 rounded-full bg-white border border-stone-200 text-stone-700 shadow-xs">
          {preset.gatewayBadge}
        </span>
      </header>

      {/* Preset Switcher: Online Gateways + Everyday Nigerian Places */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 mb-6">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {NIGERIAN_PRESETS.map((p) => (
            <button
              key={p.id}
              onClick={() => {
                setSelectedPresetId(p.id);
                setPaymentOutcome({ kind: 'awaiting' });
              }}
              className={`rounded-2xl border p-3 text-left transition cursor-pointer ${
                selectedPresetId === p.id
                  ? 'bg-neutral-900 text-white border-neutral-900 shadow-sm'
                  : 'bg-white text-stone-800 border-stone-200 hover:border-stone-400'
              }`}
            >
              <div className="text-xs font-bold">{p.label}</div>
              <div
                className={`text-[11px] mt-0.5 tabular-nums ${
                  selectedPresetId === p.id ? 'text-teal-300' : 'text-stone-500'
                }`}
              >
                ₦{p.ngnAmount.toLocaleString()} · {p.bankName.split(' ')[0]}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Main Split Layout: Nigerian Bank Transfer Checkout (Left) + Spree Extension (Right) */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 pb-16 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* LEFT: Merchant Paystack / Flutterwave / Korapay / Shop Bank Transfer Modal */}
        <section className="lg:col-span-7 bg-white rounded-3xl border border-stone-200/90 shadow-sm p-6 sm:p-8 space-y-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <span className="inline-block text-[11px] font-bold uppercase tracking-wider text-teal-700 bg-teal-50 px-2.5 py-1 rounded-full mb-2">
                Pay with Bank Transfer
              </span>
              <h1 className="text-xl font-bold tracking-tight">
                Transfer ₦{preset.ngnAmount.toLocaleString()} to {preset.merchantName}
              </h1>
              <p className="text-xs text-stone-500 mt-1">
                This merchant has <strong>zero crypto integration</strong> — they just show a
                standard Nigerian bank account via {preset.gatewayBadge}. Pay it directly from
                Spree on the right.
              </p>
            </div>
            <div className="text-right shrink-0">
              <div className="text-[11px] text-stone-500">Exact Amount Due</div>
              <div className="text-2xl font-bold tabular-nums">
                ₦{preset.ngnAmount.toLocaleString()}
              </div>
            </div>
          </div>

          {/* Realistic Paystack / Flutterwave / Korapay / POS Account Box */}
          <div className="rounded-2xl bg-[#FAF9F6] border border-stone-200 p-5 space-y-4">
            <div className="flex items-center justify-between text-xs text-stone-500 pb-3 border-b border-stone-200/80">
              <span className="inline-flex items-center gap-1.5 font-semibold text-stone-700">
                <Building2 className="w-4 h-4 text-teal-700" />
                {preset.gatewayBadge} Account Details
              </span>
              <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                <Clock className="w-3.5 h-3.5" />
                {preset.kind === 'online-gateway' ? 'Expires in 29:42' : 'Static Shop Account'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-stone-400 font-semibold">
                  Bank Name
                </div>
                <div className="text-base font-bold mt-0.5">{activeTarget.bankName}</div>
              </div>

              <div>
                <div className="text-[11px] uppercase tracking-wider text-stone-400 font-semibold">
                  Account Number (NUBAN)
                </div>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="text-lg font-bold font-mono tracking-wider">
                    {activeTarget.accountNumber}
                  </span>
                  <button
                    type="button"
                    onClick={copyAccNumber}
                    className="p-1.5 rounded-lg bg-white border border-stone-200 hover:bg-stone-100 cursor-pointer"
                    title="Copy account number"
                  >
                    <Copy className="w-3.5 h-3.5 text-stone-600" />
                  </button>
                  {copiedAccount && (
                    <span className="text-[11px] font-semibold text-teal-700">Copied</span>
                  )}
                </div>
              </div>

              <div className="sm:col-span-2">
                <div className="text-[11px] uppercase tracking-wider text-stone-400 font-semibold">
                  Amount to Transfer (Exact Naira)
                </div>
                <div className="text-xl font-bold tabular-nums mt-0.5">
                  ₦{activeTarget.ngnAmount.toLocaleString()}.00
                </div>
              </div>
            </div>
          </div>

          {/* Outcome States */}
          {paymentOutcome.kind === 'paid' && (
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-5 space-y-2">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-bold text-emerald-950">
                    Payment Received by {preset.merchantName}!
                  </div>
                  <p className="text-xs text-emerald-900/90 mt-1 leading-relaxed">
                    {preset.gatewayBadge} confirmed the incoming NIBSS/NIP bank transfer of{' '}
                    <strong>₦{activeTarget.ngnAmount.toLocaleString()}</strong> (Nomba Ref:{' '}
                    <code className="font-mono">{paymentOutcome.ref}</code>). Your order / receipt
                    is confirmed — merchant received Naira without knowing crypto funded it!
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPaymentOutcome({ kind: 'awaiting' })}
                className="rounded-xl bg-emerald-800 text-white px-3.5 py-2 text-xs font-semibold hover:bg-emerald-900 cursor-pointer"
              >
                Start Another Payment
              </button>
            </div>
          )}

          {paymentOutcome.kind === 'pending' && (
            <div className="rounded-2xl bg-amber-50 border border-amber-200 p-5 flex items-start gap-3">
              <Clock className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-bold text-amber-950">
                  Waiting for NIBSS/NIP Transfer Confirmation...
                </div>
                <p className="text-xs text-amber-900/90 mt-1 leading-relaxed">
                  Nomba returned <code>201 PENDING_BILLING</code> for{' '}
                  <code className="font-mono">{paymentOutcome.ref}</code>. Trigger{' '}
                  <strong>payout_success</strong> or <strong>payout_refund</strong> in the Spree
                  panel on the right to see async webhook reconciliation!
                </p>
              </div>
            </div>
          )}

          {paymentOutcome.kind === 'refunded' && (
            <div className="rounded-2xl bg-blue-50 border border-blue-200 p-5 space-y-2">
              <div className="flex items-start gap-3">
                <ShieldAlert className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-bold text-blue-950">
                    NIP Transfer Failed — Protected by Spree Auto-Refund
                  </div>
                  <p className="text-xs text-blue-900/90 mt-1 leading-relaxed">
                    {paymentOutcome.message} Your reserved USD spending balance was automatically
                    restored in full so you never lose crypto.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPaymentOutcome({ kind: 'awaiting' })}
                className="rounded-xl bg-blue-800 text-white px-3.5 py-2 text-xs font-semibold hover:bg-blue-900 cursor-pointer"
              >
                Try Again
              </button>
            </div>
          )}

          {paymentOutcome.kind === 'awaiting' && (
            <div className="rounded-2xl border border-dashed border-stone-300 p-4 text-xs text-stone-500 flex flex-wrap items-center justify-between gap-3">
              <span>
                Waiting for bank transfer of{' '}
                <strong>₦{activeTarget.ngnAmount.toLocaleString()}</strong> to{' '}
                <strong>{activeTarget.bankName}</strong>...
              </span>
              <button
                type="button"
                data-spree-confirm-transfer="true"
                onClick={() =>
                  setPaymentOutcome({
                    kind: 'paid',
                    ref: `AUTO_${Date.now().toString().slice(-6)}`,
                    message: 'Confirmed via merchant transfer verification button.',
                  })
                }
                className="rounded-xl bg-stone-900 text-white px-3.5 py-2 text-xs font-semibold hover:bg-stone-800 cursor-pointer"
              >
                I&apos;ve sent the money
              </button>
            </div>
          )}
        </section>

        {/* RIGHT: Spree Companion Extension Panel */}
        <div className="lg:col-span-5 lg:sticky lg:top-6">
          <SpreePanel target={activeTarget} onTransferOutcome={handleTransferOutcome} />
        </div>
      </main>
    </div>
  );
}
