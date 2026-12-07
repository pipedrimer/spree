import React, { useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  History,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import {
  AssetHealthSignal,
  BankAccountLookupResult,
  BankTransferRecord,
  calculateFundingFee,
  CheckoutQuoteResponse,
  FundingRecord,
  MIN_TRANSFER_NGN,
  NigerianBank,
  parseNigerianVendorText,
  PaymentChannel,
  ReceiptThenVsNow,
  SupportedAsset,
  TransferStatus,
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

function SpreeLogoMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <rect
        width="64"
        height="64"
        rx="18"
        fill="#141419"
        stroke="rgba(184,255,87,0.38)"
        strokeWidth="2.5"
      />
      <path
        d="M45 17H23c-3.3 0-6 2.7-6 6v5.5c0 3.3 2.7 6 6 6h18c1.1 0 2 .9 2 2v4c0 1.1-.9 2-2 2H19v7.5h22c3.3 0 6-2.7 6-6v-5.5c0-3.3-2.7-6-6-6H23c-1.1 0-2-.9-2-2v-4c0-1.1.9-2 2-2h22V17z"
        fill="#B8FF57"
      />
    </svg>
  );
}

function formatStatus(status: TransferStatus): { label: string; style: string } {
  switch (status) {
    case 'TRANSFER_SUCCESS':
      return {
        label: 'Delivered',
        style: 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/25',
      };
    case 'TRANSFER_PENDING':
    case 'ACCOUNT_VERIFIED':
    case 'FUNDS_RESERVED':
      return {
        label: 'Sending',
        style: 'bg-amber-400/15 text-amber-300 border border-amber-400/25',
      };
    default:
      return {
        label: 'Refunded',
        style: 'bg-sky-500/15 text-sky-300 border border-sky-500/25',
      };
  }
}

function MiniSparkline({ points }: { points: Array<{ ts: number; priceUsd: number }> }) {
  if (points.length < 2) return null;
  const prices = points.map((p) => p.priceUsd);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const span = max - min || 1;
  const width = 104;
  const height = 24;
  const d = points
    .map((p, idx) => {
      const x = (idx / (points.length - 1)) * width;
      const y = height - ((p.priceUsd - min) / span) * (height - 4) - 2;
      return `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="overflow-visible">
      <path
        d={d}
        fill="none"
        stroke="#B8FF57"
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

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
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

  // Manual bank pay + Smart Paste
  const [smartPasteInput, setSmartPasteInput] = useState('');
  const [manualBankCode, setManualBankCode] = useState('');
  const [manualAccNumber, setManualAccNumber] = useState('');
  const [manualNgnAmount, setManualNgnAmount] = useState('');
  const [manualNarration, setManualNarration] = useState('');
  const [manualLookup, setManualLookup] = useState<BankAccountLookupResult | null>(null);
  const [manualQuote, setManualQuote] = useState<CheckoutQuoteResponse | null>(null);

  const [fundUsdAmount, setFundUsdAmount] = useState('50');
  const [copiedAddr, setCopiedAddr] = useState(false);

  const [pendingTransfer, setPendingTransfer] = useState<BankTransferRecord | null>(null);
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
          err instanceof Error ? err.message : 'Start the Spree backend to load live rates.'
        );
      }
    })();
  }, []);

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
        // Handled on action
      }
    })();
  }, [target.ngnAmount, target.accountNumber, target.bankCode, target.merchantName]);

  useEffect(() => {
    if (payMode !== 'manual' || !manualBankCode) return;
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
    if (!Number.isFinite(amt) || amt <= 0) {
      setManualQuote(null);
      return;
    }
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
      setStatusMsg('Your Spree wallet is ready. Send USDC, USDT, or SOL to start spending.');
      if (res.account.availableBalanceUsd === 0) setTab('deposit');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Signup failed');
    } finally {
      setBusy(false);
    }
  }

  async function handleDevnetDemoDeposit() {
    if (!account) return;
    const netUsd = Number(fundUsdAmount);
    if (!Number.isFinite(netUsd) || netUsd <= 0) return;
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await client.claimDeposit({
        userId: account.userId,
        asset: 'USDC',
        netFundingUsd: netUsd,
        useDevnetDemo: true,
      });
      setAccount(res.account);
      setStatusMsg(
        `Added ₦${Math.round(res.funding.netFundingUsd * ngnPerUsd).toLocaleString()} to your Spree balance.`
      );
      await refreshAccount(account.userId);
      setTab('pay');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to credit test deposit');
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
          `Paid ₦${res.transfer.ngnAmount.toLocaleString()} to ${res.transfer.accountName}!`
        );
      } else if (res.transfer.status === 'TRANSFER_PENDING') {
        setPendingTransfer(res.transfer);
        setStatusMsg(
          `₦${res.transfer.ngnAmount.toLocaleString()} is on the way to ${res.transfer.accountName}.`
        );
      } else {
        const cleanDetail = (res.transfer.failureReason || res.message).replace(/\.+$/, '');
        setErrorMsg(`${cleanDetail}. Your Spree balance has been restored 100%.`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Payment could not be completed');
    } finally {
      setBusy(false);
    }
  }

  async function handlePayManualBank(e: React.FormEvent) {
    e.preventDefault();
    if (!account || !manualLookup) return;
    const amt = Number(manualNgnAmount);
    if (!Number.isFinite(amt) || amt < MIN_TRANSFER_NGN) return;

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
          `Delivered ₦${amt.toLocaleString()} to ${manualLookup.accountName} (${manualLookup.bankName}).`
        );
      } else if (res.transfer.status === 'TRANSFER_PENDING') {
        setStatusMsg(`₦${amt.toLocaleString()} is on the way to ${manualLookup.accountName}.`);
      } else {
        setErrorMsg(res.transfer.failureReason || res.message);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Bank transfer failed');
    } finally {
      setBusy(false);
    }
  }

  async function handleSimulateSettlement(eventType: 'payout_success' | 'payout_refund') {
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
            ? `₦${res.transfer.ngnAmount.toLocaleString()} delivered!`
            : `Transfer refunded — your Spree balance was restored in full.`,
      });
      setStatusMsg(
        eventType === 'payout_success'
          ? `Delivered ₦${res.transfer.ngnAmount.toLocaleString()} to ${res.transfer.accountName}!`
          : `Transfer reversed — 100% of your Spree balance has been restored.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not update transfer status');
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
        `Detected ${[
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

  const ngnPerUsd = quote?.ngnPerUsdRate ?? guard?.ngnPerUsdRate ?? 1360;
  const availableNgn = Math.round((account?.availableBalanceUsd ?? 0) * ngnPerUsd);
  const feePreview = calculateFundingFee(
    Number(fundUsdAmount) || 0,
    health?.platformFeeBps ?? 50,
    health?.platformMinFeeUsd ?? 0.1
  );

  const targetBelowMin = target.ngnAmount < MIN_TRANSFER_NGN;
  const hasEnoughForTarget =
    account !== null && quote !== null && account.availableBalanceUsd >= quote.usdEquivalent;

  const manualNum = Number(manualNgnAmount || 0);
  const manualBelowMin = manualNgnAmount.trim() !== '' && manualNum < MIN_TRANSFER_NGN;
  const manualExceedsBalance =
    account !== null &&
    ((manualQuote !== null && manualQuote.usdEquivalent > account.availableBalanceUsd) ||
      (manualNum > 0 && manualNum > availableNgn));
  const manualValidationErr = manualBelowMin
    ? `Minimum transaction is ₦${MIN_TRANSFER_NGN.toLocaleString()}.`
    : manualExceedsBalance
      ? `Exceeds your Spree balance (₦${availableNgn.toLocaleString()} available).`
      : null;

  return (
    <aside className="bg-[#09090B] text-white rounded-[28px] border border-white/[0.1] shadow-2xl shadow-black/25 overflow-hidden flex flex-col">
      {/* Spree Header */}
      <div className="spree-hero-glow px-5 py-4 border-b border-white/[0.08] flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <SpreeLogoMark size={34} />
          <div>
            <div className="flex items-center gap-2">
              <span className="font-display text-base font-bold tracking-tight">spree</span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#B8FF57]/12 text-[#B8FF57] border border-[#B8FF57]/25">
                Instant Pay
              </span>
            </div>
            <div className="text-[11px] text-zinc-400">Spend crypto like Naira anywhere</div>
          </div>
        </div>
        {account && (
          <button
            onClick={() => void refreshAccount()}
            className="p-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] transition cursor-pointer"
            title="Refresh live rates & balance"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-zinc-300 ${busy ? 'animate-spin' : ''}`} />
          </button>
        )}
      </div>

      <div className="p-5 flex-1 flex flex-col gap-4">
        {errorMsg && (
          <div className="rounded-2xl bg-red-500/12 border border-red-500/25 px-3.5 py-2.5 text-xs text-red-200 leading-relaxed">
            {errorMsg}
          </div>
        )}
        {statusMsg && (
          <div className="rounded-2xl bg-[#B8FF57]/10 border border-[#B8FF57]/25 px-3.5 py-2.5 text-xs text-[#E4FFA8] leading-relaxed">
            {statusMsg}
          </div>
        )}

        {/* Detected Checkout Quote Card */}
        {quote && (
          <div className="rounded-2xl bg-[#141419] border border-white/[0.08] p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs text-zinc-400">Checkout Total</span>
              <span className="font-display text-lg font-bold tabular-nums text-white">
                ₦{quote.ngnAmount.toLocaleString(undefined, { maximumFractionDigits: 2 })}
              </span>
            </div>
            <div className="flex items-center justify-between text-[11px] text-zinc-400 pt-1.5 border-t border-white/[0.07]">
              <span>
                $1 = ₦{quote.ngnPerUsdRate.toLocaleString()} · ~
                {quote.assets.SOL.cryptoAmount.toFixed(4)} SOL
              </span>
              <span className="font-semibold text-[#B8FF57]">
                0% checkout markup
              </span>
            </div>
          </div>
        )}

        {!account ? (
          <form onSubmit={handleSignup} className="space-y-3.5">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#B8FF57] bg-[#B8FF57]/10 border border-[#B8FF57]/20 px-2.5 py-1 rounded-full">
              <Zap className="w-3 h-3" /> 10-second setup · No wallet connect
            </div>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Enter your <strong className="text-white">name and email</strong> to get your personal
              Spree Solana deposit address. Fund from Binance, Bybit, or Phantom — then pay any
              Nigerian store, restaurant, or checkout in one tap.
            </p>
            <div className="space-y-2.5">
              <input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                placeholder="Full name"
                className="w-full rounded-xl bg-[#16161C] border border-white/[0.1] px-3.5 py-2.5 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#B8FF57]"
              />
              <input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                type="email"
                required
                placeholder="Email address"
                className="w-full rounded-xl bg-[#16161C] border border-white/[0.1] px-3.5 py-2.5 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#B8FF57]"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-[#B8FF57] text-[#09090B] py-3 text-xs font-bold tracking-tight hover:bg-[#c8ff7a] transition cursor-pointer disabled:opacity-50"
            >
              {busy ? 'Creating Spree Wallet...' : 'Get Started with Spree →'}
            </button>
          </form>
        ) : (
          <>
            {/* Naira-Only Balance Bar */}
            <div className="spree-hero-glow rounded-2xl border border-white/[0.09] px-4 py-3.5 flex items-center justify-between">
              <div>
                <div className="text-[11px] text-zinc-400">{account.fullName} · Spree Balance</div>
                <div className="font-display text-3xl font-bold tracking-tight tabular-nums leading-tight mt-0.5">
                  ₦{availableNgn.toLocaleString()}
                </div>
                {account.reservedBalanceUsd > 0 && (
                  <div className="text-[11px] text-amber-300 mt-0.5 tabular-nums">
                    ₦{Math.round(account.reservedBalanceUsd * ngnPerUsd).toLocaleString()} in transit
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setTab('deposit')}
                className="rounded-xl bg-white/[0.07] hover:bg-white/[0.12] border border-white/[0.1] px-3 py-2 text-[11px] font-semibold text-[#B8FF57] cursor-pointer"
              >
                + Add Crypto
              </button>
            </div>

            {/* Segmented Tabs */}
            <div className="grid grid-cols-3 gap-1.5 bg-[#141419] p-1 rounded-2xl border border-white/[0.07]">
              {[
                { id: 'pay', label: 'Pay', icon: Send },
                { id: 'deposit', label: 'Add Crypto', icon: ArrowDownLeft },
                { id: 'activity', label: 'Activity', icon: History },
              ].map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  onClick={() => setTab(id as 'pay' | 'deposit' | 'activity')}
                  className={`py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    tab === id
                      ? 'bg-[#B8FF57] text-[#09090B]'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </button>
              ))}
            </div>

            {/* TAB 1: PAY */}
            {tab === 'pay' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-1.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setPayMode('detected')}
                    className={`py-2 rounded-xl font-semibold border transition cursor-pointer ${
                      payMode === 'detected'
                        ? 'bg-white/[0.08] border-[#B8FF57]/40 text-white'
                        : 'border-white/[0.08] text-zinc-400 hover:text-white'
                    }`}
                  >
                    Active Checkout
                  </button>
                  <button
                    type="button"
                    onClick={() => setPayMode('manual')}
                    className={`py-2 rounded-xl font-semibold border transition cursor-pointer ${
                      payMode === 'manual'
                        ? 'bg-white/[0.08] border-[#B8FF57]/40 text-white'
                        : 'border-white/[0.08] text-zinc-400 hover:text-white'
                    }`}
                  >
                    Any Shop / Bank
                  </button>
                </div>

                {pendingTransfer && account.solanaNetwork === 'devnet' && (
                  <div className="rounded-2xl border border-amber-400/30 bg-amber-400/10 p-3.5 space-y-2.5 text-xs">
                    <div className="flex items-center gap-1.5 font-bold text-amber-200">
                      <Clock className="w-4 h-4" />
                      Transfer in Transit (Demo Controls)
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => void handleSimulateSettlement('payout_success')}
                        disabled={busy}
                        className="rounded-xl bg-[#B8FF57] text-[#09090B] py-2 text-[11px] font-bold cursor-pointer"
                      >
                        Confirm Delivery
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSimulateSettlement('payout_refund')}
                        disabled={busy}
                        className="rounded-xl bg-white/[0.08] text-white py-2 text-[11px] font-semibold cursor-pointer"
                      >
                        Simulate Refund
                      </button>
                    </div>
                  </div>
                )}

                {payMode === 'detected' ? (
                  <div className="space-y-3">
                    {detectedLookup && (
                      <div className="rounded-2xl bg-[#141419] border border-white/[0.08] p-3.5 text-xs space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-zinc-400">Verified Recipient</span>
                          <span className="inline-flex items-center gap-1 font-bold text-emerald-300 text-right">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            {detectedLookup.accountName}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-zinc-400">Bank Account</span>
                          <span className="font-medium text-white">
                            {detectedLookup.bankName} ·{' '}
                            <span className="font-mono-code text-zinc-300">
                              {detectedLookup.accountNumber}
                            </span>
                          </span>
                        </div>
                      </div>
                    )}

                    {targetBelowMin ? (
                      <div className="rounded-xl bg-red-500/12 border border-red-500/25 p-3 text-xs text-red-200">
                        Minimum transaction amount is ₦{MIN_TRANSFER_NGN.toLocaleString()}.
                      </div>
                    ) : !hasEnoughForTarget ? (
                      <div className="rounded-2xl bg-amber-400/10 border border-amber-400/25 p-3.5 text-xs text-amber-200 space-y-2.5">
                        <div className="font-semibold">
                          Your Spree balance (₦{availableNgn.toLocaleString()}) is below ₦
                          {target.ngnAmount.toLocaleString()}.
                        </div>
                        <button
                          type="button"
                          onClick={() => setTab('deposit')}
                          className="w-full rounded-xl bg-[#B8FF57] text-[#09090B] py-2 text-xs font-bold cursor-pointer"
                        >
                          Add Crypto to Top Up →
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handlePayDetectedCheckout()}
                        disabled={busy}
                        className="w-full rounded-xl bg-[#B8FF57] text-[#09090B] py-3.5 text-sm font-bold tracking-tight hover:bg-[#c8ff7a] disabled:opacity-50 transition cursor-pointer"
                      >
                        {busy
                          ? 'Paying with Spree...'
                          : `Pay ₦${target.ngnAmount.toLocaleString()} with Spree`}
                      </button>
                    )}
                  </div>
                ) : (
                  <form onSubmit={handlePayManualBank} className="space-y-2.5 text-xs">
                    <div className="rounded-2xl bg-[#141419] border border-dashed border-white/[0.14] p-3 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-[#B8FF57] inline-flex items-center gap-1">
                          <Sparkles className="w-3 h-3" /> Smart Paste
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            handleSmartPaste('Send 18,500 to 0000000201 GTBank — Buka Bistro')
                          }
                          className="text-[10px] font-semibold text-zinc-400 hover:text-white underline cursor-pointer"
                        >
                          Try sample
                        </button>
                      </div>
                      <input
                        value={smartPasteInput}
                        onChange={(e) => handleSmartPaste(e.target.value)}
                        placeholder='Paste "24.5k to 0123456789 OPay — Amaka"'
                        className="w-full rounded-lg bg-black/50 border border-white/[0.08] px-2.5 py-1.5 text-[11px] text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#B8FF57]"
                      />
                    </div>

                    <select
                      value={manualBankCode}
                      onChange={(e) => setManualBankCode(e.target.value)}
                      className="w-full rounded-xl bg-[#16161C] border border-white/[0.1] px-3 py-2 text-white"
                    >
                      {banks.map((b) => (
                        <option key={b.code} value={b.code} className="bg-[#121216]">
                          {b.name}
                        </option>
                      ))}
                    </select>

                    <div className="grid grid-cols-2 gap-2">
                      <input
                        value={manualAccNumber}
                        onChange={(e) =>
                          setManualAccNumber(e.target.value.replace(/\D/g, '').slice(0, 10))
                        }
                        placeholder="10-digit account"
                        maxLength={10}
                        required
                        className="rounded-xl bg-[#16161C] border border-white/[0.1] px-3 py-2 font-mono-code text-white placeholder:text-zinc-500"
                      />
                      <input
                        type="number"
                        min={MIN_TRANSFER_NGN}
                        value={manualNgnAmount}
                        onChange={(e) => setManualNgnAmount(e.target.value)}
                        placeholder="₦500+ amount"
                        required
                        className="rounded-xl bg-[#16161C] border border-white/[0.1] px-3 py-2 font-display font-bold tabular-nums text-white placeholder:text-zinc-500"
                      />
                    </div>

                    {manualLookup && (
                      <div className="rounded-xl bg-emerald-500/12 border border-emerald-500/25 px-3 py-2 text-[11px] font-semibold text-emerald-300 flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        {manualLookup.accountName}
                      </div>
                    )}

                    {manualValidationErr && (
                      <div className="rounded-xl bg-red-500/12 border border-red-500/25 px-3 py-2 text-[11px] text-red-200">
                        {manualValidationErr}
                      </div>
                    )}

                    <input
                      value={manualNarration}
                      onChange={(e) => setManualNarration(e.target.value)}
                      placeholder="Optional note (e.g. Dinner)"
                      className="w-full rounded-xl bg-[#16161C] border border-white/[0.1] px-3 py-2 text-white placeholder:text-zinc-500"
                    />

                    <button
                      type="submit"
                      disabled={busy || !manualLookup || !manualNgnAmount || Boolean(manualValidationErr)}
                      className="w-full rounded-xl bg-[#B8FF57] text-[#09090B] py-3 font-bold hover:bg-[#c8ff7a] disabled:opacity-35 cursor-pointer"
                    >
                      {busy
                        ? 'Sending...'
                        : manualNgnAmount
                          ? `Pay ₦${Number(manualNgnAmount).toLocaleString()} with Spree`
                          : 'Pay with Spree'}
                    </button>
                  </form>
                )}
              </div>
            )}

            {/* TAB 2: ADD CRYPTO */}
            {tab === 'deposit' && (
              <div className="space-y-3">
                <div className="rounded-2xl bg-[#141419] border border-white/[0.08] p-4 space-y-3">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span>Your Solana Deposit Address</span>
                    <a
                      href={`https://explorer.solana.com/address/${account.depositWalletAddress}${
                        account.solanaNetwork === 'devnet' ? '?cluster=devnet' : ''
                      }`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[11px] text-zinc-400 hover:text-[#B8FF57] inline-flex items-center gap-0.5 font-medium"
                    >
                      Explorer <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                  <p className="text-[11px] text-zinc-400 leading-relaxed">
                    Send <strong className="text-white">USDC, USDT, or SOL</strong> from Binance,
                    Bybit, Phantom, or any wallet. Your Naira balance updates automatically.
                  </p>
                  <button
                    type="button"
                    onClick={copyAddress}
                    className="w-full text-left flex items-center gap-2.5 bg-black/60 border border-white/[0.1] hover:border-[#B8FF57]/50 rounded-xl p-3 transition cursor-pointer"
                  >
                    <code className="font-mono-code text-[11px] break-all flex-1 text-zinc-200">
                      {account.depositWalletAddress}
                    </code>
                    <span className="w-8 h-8 rounded-lg bg-white/[0.07] flex items-center justify-center shrink-0">
                      {copiedAddr ? (
                        <Check className="w-4 h-4 text-[#B8FF57]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 text-zinc-300" />
                      )}
                    </span>
                  </button>
                  <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/20 px-3 py-2 text-[11px] text-emerald-200 flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-[#B8FF57] animate-pulse shrink-0" />
                    <span>Auto-watching for USDC, USDT &amp; SOL (~12s) · 0.5% flat fee</span>
                  </div>
                </div>

                {guard && (
                  <div className="rounded-2xl bg-[#141419] border border-white/[0.08] p-3.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#B8FF57]">
                        <Sparkles className="w-3.5 h-3.5" />
                        Market Health
                      </span>
                      <MiniSparkline points={sparkline} />
                    </div>
                    <p className="text-[11px] text-zinc-400 leading-relaxed">{guard.headline}</p>
                    <div className="grid grid-cols-3 gap-1.5 pt-1">
                      {(['USDC', 'USDT', 'SOL'] as SupportedAsset[]).map((asset) => {
                        const sig = guard.signals.find((s) => s.asset === asset);
                        return (
                          <div
                            key={asset}
                            className="rounded-xl bg-white/[0.03] border border-white/[0.07] p-2 text-center"
                          >
                            <div className="text-[11px] font-bold text-white">{asset}</div>
                            <div className="text-[10px] text-zinc-400 tabular-nums">
                              {sig ? `₦${sig.priceNgn.toLocaleString()}` : '...'}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {account.solanaNetwork === 'devnet' && (
                  <div className="rounded-2xl bg-[#141419] border border-white/[0.08] p-3 space-y-2">
                    <div className="flex gap-2">
                      <input
                        type="number"
                        min="1"
                        value={fundUsdAmount}
                        onChange={(e) => setFundUsdAmount(e.target.value)}
                        className="w-24 rounded-xl bg-black/50 border border-white/[0.1] px-3 py-1.5 text-xs font-bold tabular-nums text-white"
                      />
                      <button
                        type="button"
                        onClick={() => void handleDevnetDemoDeposit()}
                        disabled={busy}
                        className="flex-1 rounded-xl bg-[#B8FF57] text-[#09090B] py-2 text-xs font-bold cursor-pointer"
                      >
                        Test Top-Up (₦{Math.round(feePreview.netFundingUsd * ngnPerUsd).toLocaleString()})
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: ACTIVITY */}
            {tab === 'activity' && (
              <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
                {thenVsNow && (
                  <div
                    ref={(el) => el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })}
                    className="rounded-2xl bg-[#B8FF57]/10 border border-[#B8FF57]/25 p-3 text-xs space-y-1"
                  >
                    <div className="flex justify-between items-center font-bold text-[#B8FF57]">
                      <span>Then vs Now Insight</span>
                      <button
                        type="button"
                        onClick={() => setThenVsNow(null)}
                        className="text-[11px] underline text-zinc-300 cursor-pointer"
                      >
                        Close
                      </button>
                    </div>
                    <p className="text-[11px] text-zinc-200 leading-relaxed">
                      {thenVsNow.plainEnglishSummary}
                    </p>
                  </div>
                )}

                <div className="flex justify-between items-center">
                  <span className="text-xs font-bold text-zinc-300">Recent Activity</span>
                  <button
                    type="button"
                    onClick={() => setShowLedger((v) => !v)}
                    className="text-[11px] font-semibold text-[#B8FF57] hover:underline cursor-pointer"
                  >
                    {showLedger ? 'Receipts' : `Audit Log (${ledger.length})`}
                  </button>
                </div>

                {showLedger ? (
                  <div className="space-y-1.5">
                    {ledger.map((entry) => (
                      <div
                        key={entry.id}
                        className="rounded-xl bg-[#141419] border border-white/[0.07] p-2.5 text-[11px]"
                      >
                        <div className="flex justify-between font-semibold text-zinc-200">
                          <span className="font-mono-code text-[10px] text-zinc-400">
                            {entry.entryType}
                          </span>
                          <span className="tabular-nums text-[#B8FF57]">
                            {entry.amountUsd >= 0 ? '+' : ''}${entry.amountUsd.toFixed(2)}
                          </span>
                        </div>
                        <div className="text-zinc-500 mt-0.5">{entry.note}</div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <>
                    {transfers.length === 0 && fundings.length === 0 && (
                      <div className="rounded-2xl bg-[#141419] border border-white/[0.07] p-5 text-center text-xs text-zinc-500">
                        No transactions yet.
                      </div>
                    )}
                    {transfers.map((t) => {
                      const badge = formatStatus(t.status);
                      return (
                        <div
                          key={t.id}
                          className="rounded-2xl bg-[#141419] border border-white/[0.07] p-3 text-xs space-y-1.5"
                        >
                          <div className="flex justify-between items-center gap-2">
                            <span className="font-semibold text-white truncate">
                              {t.accountName}
                            </span>
                            <span className="font-display font-bold tabular-nums shrink-0">
                              ₦{t.ngnAmount.toLocaleString()}
                            </span>
                          </div>
                          <div className="flex justify-between items-center text-[11px] text-zinc-400">
                            <span>{t.bankName}</span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${badge.style}`}
                            >
                              {badge.label}
                            </span>
                          </div>
                          {t.failureReason && (
                            <div className="text-[11px] text-sky-300 flex items-center gap-1">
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
                            className="text-[11px] font-medium text-[#B8FF57] hover:underline cursor-pointer"
                          >
                            Compare SOL value: Then vs Now →
                          </button>
                        </div>
                      );
                    })}
                    {fundings.map((f) => (
                      <div
                        key={f.id}
                        className="rounded-2xl bg-[#141419] border border-white/[0.07] p-3 text-xs flex justify-between items-center"
                      >
                        <div>
                          <div className="font-semibold text-white flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#B8FF57]" />
                            Added {f.asset}
                          </div>
                          <a
                            href={f.explorerUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[11px] text-zinc-400 hover:text-[#B8FF57] inline-flex items-center gap-0.5"
                          >
                            View onchain <ExternalLink className="w-2.5 h-2.5" />
                          </a>
                        </div>
                        <div className="text-right font-display font-bold text-[#B8FF57] tabular-nums">
                          +₦{Math.round(f.netFundingUsd * ngnPerUsd).toLocaleString()}
                        </div>
                      </div>
                    ))}
                  </>
                )}
              </div>
            )}
          </>
        )}

        <footer className="mt-auto pt-3 border-t border-white/[0.07] flex items-center justify-between text-[11px] text-zinc-500">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#B8FF57]" />
            Protected by Spree
          </span>
          <a
            href="https://www.coingecko.com/en/api"
            target="_blank"
            rel="noreferrer"
            className="text-zinc-400 hover:text-[#B8FF57] transition inline-flex items-center gap-0.5 font-medium"
          >
            Data provided by CoinGecko
            <ArrowUpRight className="w-3 h-3" />
          </a>
        </footer>
      </div>
    </aside>
  );
}
