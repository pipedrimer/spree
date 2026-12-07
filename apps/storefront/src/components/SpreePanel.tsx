import React, { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  History,
  PlusCircle,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import {
  AssetHealthSignal,
  BankAccountLookupResult,
  BankTransferRecord,
  calculateFundingFee,
  CheckoutQuoteResponse,
  FundingRecord,
  NigerianBank,
  parseNigerianVendorText,
  PaymentChannel,
  ReceiptThenVsNow,
  SupportedAsset,
  UserAccountSummary,
} from '@spree/shared';
import { client, HealthInfo, LedgerEntryItem } from '../lib/client';

export interface ActivePaymentTarget {
  merchantName: string;
  channel: PaymentChannel;
  bankCode: string;
  bankName: string;
  accountNumber: string;
  ngnAmount: number;
  simulatePending: boolean;
}

interface SpreePanelProps {
  target: ActivePaymentTarget;
  onTransferOutcome: (payload: {
    transferId: string;
    status: BankTransferRecord['status'];
    nombaTxRef: string;
    message: string;
  }) => void;
}

function MiniSparkline({ points }: { points: Array<{ ts: number; priceUsd: number }> }) {
  if (points.length < 2) return null;
  const prices = points.map((p) => p.priceUsd);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const span = max - min || 1;
  const width = 112;
  const height = 26;
  const d = points
    .map((p, idx) => {
      const x = (idx / (points.length - 1)) * width;
      const y = height - ((p.priceUsd - min) / span) * (height - 4) - 2;
      return `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  const isUp = prices[prices.length - 1] >= prices[0];
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="overflow-visible">
      <path
        d={d}
        fill="none"
        stroke={isUp ? '#0F766E' : '#B45309'}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function SpreePanel({ target, onTransferOutcome }: SpreePanelProps) {
  const [tab, setTab] = useState<'pay' | 'deposit' | 'activity'>('pay');
  const [payMode, setPayMode] = useState<'detected' | 'manual'>('detected');

  // Lightweight signup (Name + Email only — NO wallet connect, NO heavy KYC)
  const [fullName, setFullName] = useState('Chidi Okafor');
  const [email, setEmail] = useState('chidi@spree.ng');
  const [account, setAccount] = useState<UserAccountSummary | null>(null);
  const [fundings, setFundings] = useState<FundingRecord[]>([]);
  const [transfers, setTransfers] = useState<BankTransferRecord[]>([]);
  const [ledger, setLedger] = useState<LedgerEntryItem[]>([]);

  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [banks, setBanks] = useState<NigerianBank[]>([]);
  const [quote, setQuote] = useState<CheckoutQuoteResponse | null>(null);
  const [guard, setGuard] = useState<{
    signals: AssetHealthSignal[];
    recommendedAsset: SupportedAsset;
    ngnPerUsdRate: number;
    headline: string;
  } | null>(null);
  const [sparkline, setSparkline] = useState<Array<{ ts: number; priceUsd: number }>>([]);
  const [detectedLookup, setDetectedLookup] = useState<BankAccountLookupResult | null>(null);

  // Manual bank transfer inputs (pay any Nigerian shop/restaurant/supermarket)
  const [smartPasteInput, setSmartPasteInput] = useState('');
  const [manualBankCode, setManualBankCode] = useState('058');
  const [manualAccNumber, setManualAccNumber] = useState('0000000201');
  const [manualNgnAmount, setManualNgnAmount] = useState('18500');
  const [manualNarration, setManualNarration] = useState('');
  const [manualLookup, setManualLookup] = useState<BankAccountLookupResult | null>(null);
  const [manualQuote, setManualQuote] = useState<CheckoutQuoteResponse | null>(null);

  // Generated Solana deposit wallet funding state
  const [selectedAsset, setSelectedAsset] = useState<SupportedAsset>('USDC');
  const [fundUsdAmount, setFundUsdAmount] = useState('100');
  const [copiedAddr, setCopiedAddr] = useState(false);

  // Async Nomba webhook demo state
  const [pendingTransfer, setPendingTransfer] = useState<BankTransferRecord | null>(null);

  // Receipts
  const [thenVsNow, setThenVsNow] = useState<ReceiptThenVsNow | null>(null);
  const [showLedger, setShowLedger] = useState(false);

  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const [h, g, b, sp] = await Promise.all([
          client.getHealth(),
          client.getHealthGuard(),
          client.listBanks(),
          client.getSolSparkline().catch(() => ({ points: [] })),
        ]);
        setHealth(h);
        setGuard(g);
        setBanks(b.banks);
        if (b.banks.length > 0 && !b.banks.some((item) => item.code === manualBankCode)) {
          const gtb = b.banks.find((item) => /guaranty trust/i.test(item.name));
          setManualBankCode(gtb?.code ?? b.banks[0].code);
        }
        setSparkline(sp.points);
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Start the Spree API on http://localhost:4000 to load live CoinGecko & Nomba data.'
        );
      }
    })();
  }, []);

  // Re-quote & re-verify detected Nigerian checkout whenever store/gateway changes
  useEffect(() => {
    void (async () => {
      try {
        const [q, l] = await Promise.all([
          client.getQuote(target.ngnAmount),
          client.lookupAccount({
            accountNumber: target.accountNumber,
            bankCode: target.bankCode,
            merchantHint: target.merchantName,
          }),
        ]);
        setQuote(q);
        setDetectedLookup(l);
      } catch {
        // Handled on user action
      }
    })();
  }, [target.ngnAmount, target.accountNumber, target.bankCode, target.merchantName]);

  // Manual transfer lookup & quote
  useEffect(() => {
    if (payMode !== 'manual') return;
    if (/^\d{10}$/.test(manualAccNumber)) {
      void client
        .lookupAccount({ accountNumber: manualAccNumber, bankCode: manualBankCode })
        .then(setManualLookup)
        .catch(() => setManualLookup(null));
    } else {
      setManualLookup(null);
    }
  }, [payMode, manualAccNumber, manualBankCode]);

  useEffect(() => {
    if (payMode !== 'manual') return;
    const amt = Number(manualNgnAmount);
    if (!Number.isFinite(amt) || amt <= 0) return;
    const t = setTimeout(() => {
      void client
        .getQuote(amt)
        .then(setManualQuote)
        .catch(() => null);
    }, 250);
    return () => clearTimeout(t);
  }, [payMode, manualNgnAmount]);

  async function refreshAccount(userId = account?.userId) {
    if (!userId) return;
    try {
      const [acc, freshQuote] = await Promise.all([
        client.getAccount(userId),
        client.getQuote(target.ngnAmount).catch(() => null),
      ]);
      setAccount(acc.account);
      setFundings(acc.fundings);
      setTransfers(acc.transfers);
      setLedger(acc.ledger);
      if (freshQuote) setQuote(freshQuote);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to refresh Spree account');
    }
  }

  // Live auto-refresh every 8s while signed in so incoming Solana deposits & PAJ settlements reflect automatically
  useEffect(() => {
    if (!account?.userId) return;
    const interval = setInterval(() => {
      void client
        .getAccount(account.userId)
        .then((acc) => {
          setAccount(acc.account);
          setFundings(acc.fundings);
          setTransfers(acc.transfers);
          setLedger(acc.ledger);
        })
        .catch(() => null);
    }, 8_000);
    return () => clearInterval(interval);
  }, [account?.userId]);

  async function handleSignup(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await client.signup({ fullName, email });
      setAccount(res.account);
      await refreshAccount(res.account.userId);
      setStatusMsg(
        `Account created! We generated your personal Solana deposit wallet (${res.account.depositWalletAddress.slice(0, 6)}...${res.account.depositWalletAddress.slice(-4)}). No Phantom connect or heavy KYC required.`
      );
      if (res.account.availableBalanceUsd === 0) {
        setTab('deposit');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Signup failed');
    } finally {
      setBusy(false);
    }
  }

  async function handleClaimDeposit(useDevnetDemo: boolean) {
    if (!account) return;
    const netUsd = Number(fundUsdAmount);
    if (!Number.isFinite(netUsd) || netUsd <= 0) {
      setErrorMsg('Enter a valid USD amount.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await client.claimDeposit({
        userId: account.userId,
        asset: selectedAsset,
        netFundingUsd: netUsd,
        useDevnetDemo,
      });
      setAccount(res.account);
      setStatusMsg(
        `Deposited $${res.funding.netFundingUsd.toFixed(2)} (~₦${Math.round(
          res.funding.netFundingUsd * (guard?.ngnPerUsdRate ?? 1580)
        ).toLocaleString()}) into your Spree balance! Explicit $${res.funding.platformFeeUsd.toFixed(2)} platform fee routed to Spree treasury.`
      );
      await refreshAccount(account.userId);
      setTab('pay');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to verify deposit');
    } finally {
      setBusy(false);
    }
  }

  async function handlePayDetectedCheckout() {
    if (!account) return;
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    setPendingTransfer(null);
    try {
      const res = await client.sendTransfer({
        userId: account.userId,
        merchantName: target.merchantName,
        merchantUrl: window.location.href,
        channel: target.channel,
        bankCode: target.bankCode,
        accountNumber: target.accountNumber,
        ngnAmount: target.ngnAmount,
        simulatePending: target.simulatePending,
      });

      setAccount(res.account);
      await refreshAccount(account.userId);
      onTransferOutcome({
        transferId: res.transfer.id,
        status: res.transfer.status,
        nombaTxRef: res.transfer.nombaTxRef,
        message: res.message,
      });

      if (res.transfer.status === 'TRANSFER_SUCCESS') {
        setStatusMsg(
          `Paid ₦${res.transfer.ngnAmount.toLocaleString()} to ${res.transfer.accountName} via Nomba (${res.transfer.nombaTxRef})!`
        );
      } else if (res.transfer.status === 'TRANSFER_PENDING') {
        setPendingTransfer(res.transfer);
        setStatusMsg(
          `Nomba accepted transfer (${res.transfer.nombaTxRef}) as 201 PENDING_BILLING. Funds stay reserved until Nomba sends payout_success or payout_refund webhook.`
        );
      } else {
        const cleanDetail = (res.transfer.failureReason || res.message).replace(/\.+$/, '');
        setErrorMsg(
          `Transfer failed & refunded automatically: ${cleanDetail}. Your $${res.transfer.usdAmount.toFixed(2)} USD balance has been restored 100%.`
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Bank transfer failed');
    } finally {
      setBusy(false);
    }
  }

  async function handlePayManualBank(e: React.FormEvent) {
    e.preventDefault();
    if (!account || !manualLookup) return;
    const amt = Number(manualNgnAmount);
    if (!Number.isFinite(amt) || amt <= 0) return;

    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await client.sendTransfer({
        userId: account.userId,
        merchantName: manualLookup.accountName,
        merchantUrl: 'in-person://nigeria',
        channel: 'manual',
        bankCode: manualLookup.bankCode,
        accountNumber: manualLookup.accountNumber,
        ngnAmount: amt,
        narration: manualNarration || `Spree payment to ${manualLookup.accountName}`,
      });
      setAccount(res.account);
      await refreshAccount(account.userId);
      if (res.transfer.status === 'TRANSFER_SUCCESS') {
        setStatusMsg(
          `Sent ₦${amt.toLocaleString()} via Nomba to ${manualLookup.accountName} (${manualLookup.bankName}).`
        );
      } else {
        setErrorMsg(res.transfer.failureReason || res.message);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Manual bank transfer failed');
    } finally {
      setBusy(false);
    }
  }

  async function handleSimulateNombaWebhook(eventType: 'payout_success' | 'payout_refund') {
    if (!pendingTransfer || !account) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await client.triggerNombaWebhook({
        nombaTxRef: pendingTransfer.nombaTxRef,
        eventType,
      });
      setAccount(res.account);
      setPendingTransfer(null);
      await refreshAccount(account.userId);
      onTransferOutcome({
        transferId: res.transfer.id,
        status: res.transfer.status,
        nombaTxRef: res.transfer.nombaTxRef,
        message:
          eventType === 'payout_success'
            ? `Nomba payout_success webhook settled ₦${res.transfer.ngnAmount.toLocaleString()}!`
            : `Nomba payout_refund webhook received — $${res.transfer.usdAmount.toFixed(2)} USD restored to Spree balance.`,
      });
      if (eventType === 'payout_success') {
        setStatusMsg(
          `Nomba webhook (payout_success) confirmed! ₦${res.transfer.ngnAmount.toLocaleString()} settled to ${res.transfer.accountName}.`
        );
      } else {
        setStatusMsg(
          `Nomba webhook (payout_refund) reconciled! Reserved $${res.transfer.usdAmount.toFixed(2)} USD restored to your available balance.`
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Webhook simulation failed');
    } finally {
      setBusy(false);
    }
  }

  function handleSmartPaste(raw: string) {
    setSmartPasteInput(raw);
    const parsed = parseNigerianVendorText(raw, banks);
    if (parsed.bankCode) setManualBankCode(parsed.bankCode);
    if (parsed.accountNumber) setManualAccNumber(parsed.accountNumber);
    if (parsed.ngnAmount) setManualNgnAmount(String(parsed.ngnAmount));
    if (parsed.narration) setManualNarration(parsed.narration);
    if (parsed.accountNumber || parsed.ngnAmount || parsed.bankName) {
      setStatusMsg(
        `Smart Paste extracted: ${[
          parsed.bankName,
          parsed.accountNumber,
          parsed.ngnAmount ? `₦${parsed.ngnAmount.toLocaleString()}` : null,
        ]
          .filter(Boolean)
          .join(' · ')}`
      );
    }
  }

  function copyAddress() {
    if (!account) return;
    void navigator.clipboard.writeText(account.depositWalletAddress);
    setCopiedAddr(true);
    setTimeout(() => setCopiedAddr(false), 1800);
  }

  const ngnPerUsd = quote?.ngnPerUsdRate ?? guard?.ngnPerUsdRate ?? 1580;
  const availableNgn = Math.round((account?.availableBalanceUsd ?? 0) * ngnPerUsd);
  const feePreview = calculateFundingFee(
    Number(fundUsdAmount) || 0,
    health?.platformFeeBps ?? 50,
    health?.platformMinFeeUsd ?? 0.1
  );
  const hasEnoughForTarget =
    account !== null && quote !== null && account.availableBalanceUsd >= quote.usdEquivalent;

  return (
    <aside className="bg-white rounded-3xl border border-stone-200/90 shadow-lg shadow-stone-900/5 overflow-hidden flex flex-col">
      {/* Header */}
      <div className="bg-[#111827] text-white px-5 py-4 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-teal-500/20 border border-teal-400/40 text-teal-300 flex items-center justify-center font-bold">
            S
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight flex items-center gap-2">
              Spree Extension
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-teal-500/20 text-teal-200 border border-teal-400/30">
                NGN Transfer Ready
              </span>
            </div>
            <div className="text-[11px] text-stone-400">
              {health
                ? `${health.solanaNetwork} · ${
                    health.nombaProvider === 'local-nomba-simulator'
                      ? 'Sandbox Simulator'
                      : health.nombaProvider === 'paj-staging'
                        ? 'PAJ Cash (Staging)'
                        : health.nombaProvider === 'paj-production'
                          ? 'PAJ Cash (Live)'
                          : health.nombaProvider
                  }`
                : 'Connecting to Spree API...'}
            </div>
          </div>
        </div>
        {account && (
          <button
            onClick={() => void refreshAccount()}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/15 transition cursor-pointer"
            title="Refresh live CoinGecko rates & balance"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-stone-200 ${busy ? 'animate-spin' : ''}`} />
          </button>
        )}
      </div>

      <div className="p-5 flex-1 flex flex-col gap-4">
        {errorMsg && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700 leading-relaxed">
            {errorMsg}
          </div>
        )}
        {statusMsg && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-900 leading-relaxed">
            {statusMsg}
          </div>
        )}

        {/* Live CoinGecko Conversion Card for the active Nigerian shop/checkout */}
        {quote && (
          <div className="rounded-2xl bg-[#F8F7F4] border border-stone-200/80 p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-stone-500">
                Detected {target.channel.toUpperCase()} Transfer
              </span>
              <span className="text-base font-bold tabular-nums">
                ₦{quote.ngnAmount.toLocaleString(undefined, { maximumFractionDigits: 2 })}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-stone-500">Debited from Spree Balance</span>
              <span className="text-sm font-bold text-neutral-900 tabular-nums">
                ${quote.usdEquivalent.toFixed(2)} USD
              </span>
            </div>
            <div className="flex items-center justify-between text-[11px] text-stone-500 pt-1 border-t border-stone-200/70">
              <span>
                Live rate: ₦{quote.ngnPerUsdRate.toLocaleString()}/$1 · ~
                {quote.assets.SOL.cryptoAmount.toFixed(4)} SOL
              </span>
              <span className="font-semibold text-teal-700 bg-teal-50 px-2 py-0.5 rounded-full">
                Saves ~${quote.estimatedSavingsUsd.toFixed(2)} FX
              </span>
            </div>
          </div>
        )}

        {/* Lightweight Signup (Name + Email ONLY -> Generates Personal Solana Deposit Wallet) */}
        {!account ? (
          <form onSubmit={handleSignup} className="space-y-3">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-teal-800 bg-teal-50 px-2.5 py-1 rounded-full">
              <ShieldCheck className="w-3.5 h-3.5" /> No wallet connect · No heavy KYC
            </div>
            <p className="text-xs text-stone-600 leading-relaxed">
              Sign up with just your <strong>name and email</strong>. Spree generates a dedicated{' '}
              <strong>Solana deposit wallet</strong> for you — send USDC, USDT, or SOL from any
              exchange or wallet, then pay any Nigerian shop, restaurant, supermarket, or Paystack /
              Flutterwave / Korapay checkout via Nomba bank transfer.
            </p>
            <div className="space-y-2">
              <input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                placeholder="Full name (shown as bank transfer sender)"
                className="w-full rounded-xl border border-stone-200 bg-[#FAF9F6] px-3.5 py-2.5 text-xs"
              />
              <input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                type="email"
                required
                placeholder="Email address (for receipts)"
                className="w-full rounded-xl border border-stone-200 bg-[#FAF9F6] px-3.5 py-2.5 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-neutral-900 text-white py-3 text-xs font-semibold hover:bg-neutral-800 transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              {busy ? 'Generating Solana Wallet...' : 'Sign Up & Generate Solana Deposit Wallet'}
            </button>
          </form>
        ) : (
          <>
            {/* Spending Balance Bar */}
            <div className="rounded-2xl bg-neutral-900 text-white px-4 py-3.5 flex items-center justify-between">
              <div>
                <div className="text-[11px] text-stone-400">
                  {account.fullName} · Available Spending Power
                </div>
                <div className="text-2xl font-bold tabular-nums">
                  ₦{availableNgn.toLocaleString()}
                </div>
                <div className="text-[11px] text-teal-300 tabular-nums">
                  ${account.availableBalanceUsd.toFixed(2)} USD
                  {account.reservedBalanceUsd > 0 && (
                    <span className="text-amber-300 ml-2">
                      (${account.reservedBalanceUsd.toFixed(2)} reserved in NIP)
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTab('deposit')}
                className="rounded-xl bg-white/10 hover:bg-white/15 px-3 py-2 text-[11px] font-semibold text-white cursor-pointer"
              >
                + Deposit Crypto
              </button>
            </div>

            {/* Navigation Tabs */}
            <div className="grid grid-cols-3 gap-1 bg-stone-100 p-1 rounded-xl">
              {[
                { id: 'pay', label: 'Pay Transfer', icon: Send },
                { id: 'deposit', label: 'Deposit Wallet', icon: PlusCircle },
                { id: 'activity', label: 'Receipts', icon: History },
              ].map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  onClick={() => setTab(id as 'pay' | 'deposit' | 'activity')}
                  className={`py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    tab === id
                      ? 'bg-white text-neutral-900 shadow-xs'
                      : 'text-stone-500 hover:text-neutral-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </button>
              ))}
            </div>

            {/* TAB 1: PAY DETECTED CHECKOUT OR ANY NIGERIAN BANK ACCOUNT */}
            {tab === 'pay' && (
              <div className="space-y-3">
                <div className="flex gap-1.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setPayMode('detected')}
                    className={`flex-1 py-1.5 rounded-lg font-semibold border cursor-pointer ${
                      payMode === 'detected'
                        ? 'bg-teal-50 border-teal-700 text-teal-900'
                        : 'border-stone-200 text-stone-600'
                    }`}
                  >
                    Detected Store ({target.channel})
                  </button>
                  <button
                    type="button"
                    onClick={() => setPayMode('manual')}
                    className={`flex-1 py-1.5 rounded-lg font-semibold border cursor-pointer ${
                      payMode === 'manual'
                        ? 'bg-teal-50 border-teal-700 text-teal-900'
                        : 'border-stone-200 text-stone-600'
                    }`}
                  >
                    Any Shop / Bank
                  </button>
                </div>

                {pendingTransfer && (
                  <div className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-3.5 space-y-2.5 text-xs">
                    <div className="flex items-center gap-1.5 font-bold text-amber-950">
                      <Clock className="w-4 h-4 text-amber-700" />
                      Awaiting Nomba NIP Settlement Webhook
                    </div>
                    <p className="text-[11px] text-amber-900 leading-relaxed">
                      Ref <code className="font-mono">{pendingTransfer.nombaTxRef}</code> is{' '}
                      <strong>PENDING_BILLING</strong>. Your ${pendingTransfer.usdAmount.toFixed(2)}{' '}
                      stays safely reserved until Nomba confirms settlement or refund:
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => void handleSimulateNombaWebhook('payout_success')}
                        disabled={busy}
                        className="rounded-xl bg-teal-700 text-white py-2 text-[11px] font-semibold hover:bg-teal-800 cursor-pointer"
                      >
                        Trigger payout_success
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSimulateNombaWebhook('payout_refund')}
                        disabled={busy}
                        className="rounded-xl bg-white border border-amber-400 text-amber-950 py-2 text-[11px] font-semibold hover:bg-amber-100 cursor-pointer"
                      >
                        Trigger payout_refund
                      </button>
                    </div>
                  </div>
                )}

                {payMode === 'detected' ? (
                  <div className="space-y-3">
                    {detectedLookup && (
                      <div className="rounded-2xl border border-stone-200 bg-stone-50/70 p-3.5 text-xs space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-stone-500">Nomba Verified Name</span>
                          <span className="inline-flex items-center gap-1 font-bold text-emerald-800">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {detectedLookup.accountName}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-stone-500">Destination Bank</span>
                          <span className="font-semibold">
                            {detectedLookup.bankName} ·{' '}
                            <span className="font-mono">{detectedLookup.accountNumber}</span>
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-stone-500">Sender Name on Receipt</span>
                          <span className="font-semibold">{account.fullName}</span>
                        </div>
                      </div>
                    )}

                    {!hasEnoughForTarget ? (
                      <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-900 space-y-2">
                        <div className="font-semibold">
                          Need ${quote?.usdEquivalent.toFixed(2) ?? '0.00'} USD to send ₦
                          {target.ngnAmount.toLocaleString()}
                        </div>
                        <button
                          type="button"
                          onClick={() => setTab('deposit')}
                          className="w-full rounded-xl bg-amber-900 text-white py-2 text-xs font-semibold hover:bg-amber-950 cursor-pointer"
                        >
                          Fund Your Generated Solana Wallet →
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handlePayDetectedCheckout()}
                        disabled={busy}
                        className="w-full rounded-xl bg-teal-700 text-white py-3 text-sm font-semibold hover:bg-teal-800 disabled:opacity-50 transition shadow-sm cursor-pointer"
                      >
                        {busy
                          ? 'Sending Instant NIP Transfer via Nomba...'
                          : `Pay ₦${target.ngnAmount.toLocaleString()} ($${quote?.usdEquivalent.toFixed(2)}) via Nomba`}
                      </button>
                    )}
                  </div>
                ) : (
                  /* Direct Manual Bank Transfer to ANY Nigerian Shop, Restaurant or Supermarket */
                  <form onSubmit={handlePayManualBank} className="space-y-2.5 text-xs">
                    <div className="rounded-xl bg-teal-50/60 border border-dashed border-teal-300 p-2.5 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-teal-900 inline-flex items-center gap-1">
                          <Sparkles className="w-3 h-3 text-teal-700" />
                          Smart Paste (WhatsApp / IG / Vendor)
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            handleSmartPaste('Send 18,500 to 0000000201 GTBank — Buka Bistro Lekki')
                          }
                          className="text-[10px] font-semibold text-teal-700 underline cursor-pointer"
                        >
                          Try sample
                        </button>
                      </div>
                      <input
                        value={smartPasteInput}
                        onChange={(e) => handleSmartPaste(e.target.value)}
                        placeholder='Paste e.g. "Pay 24.5k to 0123456789 OPay — Amaka"'
                        className="w-full rounded-lg border border-teal-200 bg-white px-2.5 py-1.5 text-[11px]"
                      />
                    </div>
                    <div className="flex items-center gap-1.5 font-semibold text-stone-700">
                      <Building2 className="w-3.5 h-3.5 text-teal-700" />
                      Send Naira to Any Nigerian Bank Account
                    </div>
                    <select
                      value={manualBankCode}
                      onChange={(e) => setManualBankCode(e.target.value)}
                      className="w-full rounded-xl border border-stone-200 px-3 py-2 bg-white"
                    >
                      {banks.map((b) => (
                        <option key={b.code} value={b.code}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                    <input
                      value={manualAccNumber}
                      onChange={(e) =>
                        setManualAccNumber(e.target.value.replace(/\D/g, '').slice(0, 10))
                      }
                      placeholder="10-digit NUBAN (0000000201 = ok, 0000000202 = fail)"
                      maxLength={10}
                      required
                      className="w-full rounded-xl border border-stone-200 px-3 py-2 font-mono"
                    />
                    {manualLookup && (
                      <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-1.5 text-[11px] font-semibold text-emerald-800 flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {manualLookup.accountName}
                      </div>
                    )}
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="number"
                        min="100"
                        value={manualNgnAmount}
                        onChange={(e) => setManualNgnAmount(e.target.value)}
                        placeholder="₦ Amount"
                        required
                        className="rounded-xl border border-stone-200 px-3 py-2 font-bold tabular-nums"
                      />
                      <input
                        value={manualNarration}
                        onChange={(e) => setManualNarration(e.target.value)}
                        placeholder="Note (e.g. Dinner)"
                        className="rounded-xl border border-stone-200 px-3 py-2"
                      />
                    </div>
                    {manualQuote && (
                      <div className="flex justify-between text-[11px] text-stone-500">
                        <span>Debits ${manualQuote.usdEquivalent.toFixed(2)} USD</span>
                        <span>~{manualQuote.assets.SOL.cryptoAmount.toFixed(4)} SOL</span>
                      </div>
                    )}
                    <button
                      type="submit"
                      disabled={busy || !manualLookup}
                      className="w-full rounded-xl bg-teal-700 text-white py-2.5 font-semibold hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
                    >
                      {busy
                        ? 'Sending via Nomba...'
                        : `Send ₦${Number(manualNgnAmount || 0).toLocaleString()} Now`}
                    </button>
                  </form>
                )}
              </div>
            )}

            {/* TAB 2: GENERATED SOLANA DEPOSIT WALLET */}
            {tab === 'deposit' && (
              <div className="space-y-3">
                <div className="rounded-2xl border border-stone-200 bg-stone-50/70 p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span>Your Generated Solana Deposit Address</span>
                    <a
                      href={`https://explorer.solana.com/address/${account.depositWalletAddress}?cluster=${account.solanaNetwork}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[11px] text-teal-700 hover:underline inline-flex items-center gap-0.5 font-semibold"
                    >
                      Explorer <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                  <p className="text-[11px] text-stone-500 leading-relaxed">
                    Transfer <strong>USDC, USDT, or SOL</strong> from Binance, Bybit, Phantom,
                    Backpack, or any wallet to this address. No extension wallet connect required.
                  </p>
                  <div className="flex items-center gap-2 bg-white border border-stone-200 rounded-xl p-2.5">
                    <code className="text-[11px] font-mono break-all flex-1 text-neutral-900">
                      {account.depositWalletAddress}
                    </code>
                    <button
                      type="button"
                      onClick={copyAddress}
                      className="p-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 shrink-0 cursor-pointer"
                      title="Copy Solana address"
                    >
                      <Copy className="w-3.5 h-3.5 text-stone-700" />
                    </button>
                  </div>
                  {copiedAddr && (
                    <div className="text-[11px] font-semibold text-teal-700">
                      Copied Solana deposit address!
                    </div>
                  )}
                </div>

                {/* CoinGecko Peg & Volatility Health Guard */}
                {guard && (
                  <div className="rounded-2xl bg-teal-50/70 border border-teal-200/80 p-3 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-teal-900">
                        <Sparkles className="w-3.5 h-3.5 text-teal-700" />
                        CoinGecko Peg &amp; Volatility Guard
                      </span>
                      <MiniSparkline points={sparkline} />
                    </div>
                    <p className="text-[11px] text-teal-900/90 leading-relaxed">{guard.headline}</p>
                  </div>
                )}

                <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-900 flex items-center gap-2.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                  <span className="leading-snug">
                    <strong>Watching automatically</strong> for <strong>USDC, USDT &amp; SOL</strong>{' '}
                    — deposits credit your balance within ~12s (0.5% fee, min $0.10).
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {(['USDC', 'USDT', 'SOL'] as SupportedAsset[]).map((asset) => {
                    const sig = guard?.signals.find((s) => s.asset === asset);
                    return (
                      <button
                        key={asset}
                        type="button"
                        onClick={() => setSelectedAsset(asset)}
                        className={`rounded-xl border p-2 text-left transition cursor-pointer ${
                          selectedAsset === asset
                            ? 'border-teal-700 bg-teal-50/60 ring-1 ring-teal-700'
                            : 'border-stone-200 hover:bg-stone-50'
                        }`}
                      >
                        <div className="text-xs font-bold">{asset}</div>
                        <div className="text-[10px] text-stone-500 tabular-nums">
                          {sig ? `₦${sig.priceNgn.toLocaleString()}` : '...'}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {account.solanaNetwork === 'devnet' && (
                  <>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        min="1"
                        value={fundUsdAmount}
                        onChange={(e) => setFundUsdAmount(e.target.value)}
                        className="flex-1 rounded-xl border border-stone-200 px-3 py-2 text-sm font-bold tabular-nums"
                      />
                      {['50', '100', '250'].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setFundUsdAmount(preset)}
                          className="px-2.5 rounded-xl border border-stone-200 text-xs font-semibold text-stone-600 hover:bg-stone-100 cursor-pointer"
                        >
                          ${preset}
                        </button>
                      ))}
                    </div>

                    <div className="rounded-xl bg-stone-50 border border-stone-200/80 p-3 text-xs space-y-1">
                      <div className="flex justify-between">
                        <span className="text-stone-500">Spending balance credit</span>
                        <span className="font-semibold tabular-nums">
                          ${feePreview.netFundingUsd.toFixed(2)} (~₦
                          {Math.round(feePreview.netFundingUsd * ngnPerUsd).toLocaleString()})
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-stone-500">
                          Platform fee ({(feePreview.feeBps / 100).toFixed(1)}%, min $
                          {feePreview.minFeeUsd.toFixed(2)} → treasury)
                        </span>
                        <span className="font-semibold text-teal-800 tabular-nums">
                          ${feePreview.platformFeeUsd.toFixed(2)}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleClaimDeposit(true)}
                      disabled={busy}
                      className="w-full rounded-xl bg-teal-700 text-white py-2.5 text-xs font-semibold hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
                    >
                      Instant Devnet Demo Deposit
                    </button>
                  </>
                )}
              </div>
            )}

            {/* TAB 3: RECEIPTS & DOUBLE-ENTRY LEDGER */}
            {tab === 'activity' && (
              <div className="space-y-2.5 max-h-[360px] overflow-y-auto pr-1">
                {thenVsNow && (
                  <div
                    ref={(el) => el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })}
                    className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs space-y-1"
                  >
                    <div className="flex justify-between items-center font-bold text-amber-900">
                      <span>CoinGecko &ldquo;Then vs Now&rdquo; Insight</span>
                      <button
                        type="button"
                        onClick={() => setThenVsNow(null)}
                        className="text-[11px] underline text-amber-800 cursor-pointer"
                      >
                        Close
                      </button>
                    </div>
                    <p className="text-[11px] text-amber-900/90 leading-relaxed">
                      {thenVsNow.plainEnglishSummary}
                    </p>
                  </div>
                )}

                <div className="flex justify-between items-center">
                  <span className="text-xs font-bold text-stone-700">
                    Bank Transfers &amp; Crypto Deposits
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowLedger((v) => !v)}
                    className="text-[11px] font-semibold text-teal-700 hover:underline cursor-pointer"
                  >
                    {showLedger ? 'Show Receipts' : `Inspect Ledger (${ledger.length})`}
                  </button>
                </div>

                {showLedger ? (
                  <div className="space-y-1.5">
                    {ledger.map((entry) => (
                      <div
                        key={entry.id}
                        className="rounded-xl border border-stone-200 bg-stone-50 p-2.5 text-[11px]"
                      >
                        <div className="flex justify-between font-semibold">
                          <span className="font-mono text-[10px] text-stone-600">
                            {entry.entryType}
                          </span>
                          <span
                            className={`tabular-nums ${
                              entry.amountUsd >= 0 ? 'text-emerald-700' : 'text-stone-800'
                            }`}
                          >
                            {entry.amountUsd >= 0 ? '+' : ''}${entry.amountUsd.toFixed(2)}
                          </span>
                        </div>
                        <div className="text-stone-500 mt-0.5">{entry.note}</div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <>
                    {transfers.length === 0 && fundings.length === 0 && (
                      <div className="rounded-xl border border-stone-200 p-4 text-center text-xs text-stone-500">
                        No transfers yet. Deposit crypto and pay any Nigerian bank account!
                      </div>
                    )}
                    {transfers.map((t) => (
                      <div
                        key={t.id}
                        className="rounded-xl border border-stone-200 p-3 text-xs space-y-1.5"
                      >
                        <div className="flex justify-between items-center gap-2">
                          <span className="font-bold truncate">{t.accountName}</span>
                          <span className="font-bold tabular-nums shrink-0">
                            ₦{t.ngnAmount.toLocaleString()}
                          </span>
                        </div>
                        <div className="flex justify-between items-center text-[11px] text-stone-500">
                          <span>
                            {t.bankName} · ${t.usdAmount.toFixed(2)} USD
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              t.status === 'TRANSFER_SUCCESS'
                                ? 'bg-emerald-50 text-emerald-700'
                                : t.status === 'FUNDS_RELEASED' || t.status === 'TRANSFER_REFUNDED'
                                  ? 'bg-blue-50 text-blue-700'
                                  : 'bg-amber-50 text-amber-800'
                            }`}
                          >
                            {t.status}
                          </span>
                        </div>
                        <div className="text-[10px] font-mono text-stone-400">
                          Ref: {t.nombaTxRef}
                        </div>
                        {t.failureReason && (
                          <div className="text-[11px] text-blue-700 flex items-center gap-1">
                            <ShieldAlert className="w-3 h-3 shrink-0" />
                            {t.failureReason}
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            void client
                              .getThenVsNow(t.id)
                              .then(setThenVsNow)
                              .catch(() => null)
                          }
                          className="text-[11px] font-semibold text-teal-700 hover:underline cursor-pointer"
                        >
                          See SOL cost: Then vs Now →
                        </button>
                      </div>
                    ))}
                    {fundings.map((f) => (
                      <div
                        key={f.id}
                        className="rounded-xl border border-stone-200 p-3 text-xs flex justify-between items-center"
                      >
                        <div>
                          <div className="font-semibold flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            Deposited {f.asset}
                          </div>
                          <div className="text-[11px] text-stone-500">
                            Fee ${f.platformFeeUsd.toFixed(2)} → treasury ·{' '}
                            <a
                              href={f.explorerUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="text-teal-700 hover:underline inline-flex items-center gap-0.5"
                            >
                              Solana Explorer <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-bold text-emerald-700 tabular-nums">
                            +${f.netFundingUsd.toFixed(2)}
                          </div>
                          <div className="text-[10px] text-stone-400 tabular-nums">
                            {f.cryptoAmount} {f.asset}
                          </div>
                        </div>
                      </div>
                    ))}
                  </>
                )}
              </div>
            )}
          </>
        )}

        {/* CoinGecko Attribution */}
        <div className="mt-auto pt-3 border-t border-stone-200/80 flex items-center justify-between text-[11px] text-stone-500">
          <span>Live NGN FX, Solana pools &amp; charts</span>
          <a
            href="https://www.coingecko.com/en/api"
            target="_blank"
            rel="noreferrer"
            className="font-semibold text-teal-700 hover:underline inline-flex items-center gap-0.5"
          >
            Data provided by CoinGecko
            <ArrowUpRight className="w-3 h-3" />
          </a>
        </div>
      </div>
    </aside>
  );
}
