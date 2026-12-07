import React, { useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  History,
  LogOut,
  RefreshCw,
  ScanLine,
  Send,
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
  ReceiptThenVsNow,
  SupportedAsset,
  TransferStatus,
  UserAccountSummary,
} from '@spree/shared';
import { DEFAULT_API_URL, getStoredSettings, saveStoredSettings, spreeApi } from '../lib/api';

type TabKey = 'pay' | 'deposit' | 'activity';

function SpreeLogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <rect width="64" height="64" rx="18" fill="#141419" stroke="rgba(184,255,87,0.35)" strokeWidth="2.5" />
      <path
        d="M45 17H23c-3.3 0-6 2.7-6 6v5.5c0 3.3 2.7 6 6 6h18c1.1 0 2 .9 2 2v4c0 1.1-.9 2-2 2H19v7.5h22c3.3 0 6-2.7 6-6v-5.5c0-3.3-2.7-6-6-6H23c-1.1 0-2-.9-2-2v-4c0-1.1.9-2 2-2h22V17z"
        fill="#B8FF57"
      />
    </svg>
  );
}

function formatStatusLabel(status: TransferStatus): { label: string; style: string } {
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

function CoinGeckoFooter() {
  return (
    <footer className="mt-auto pt-3.5 border-t border-white/[0.06] flex items-center justify-between text-[11px] text-zinc-500">
      <span className="inline-flex items-center gap-1.5">
        <span className="w-1.5 h-1.5 rounded-full bg-[#B8FF57]" />
        Spree Instant Pay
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
  );
}

export default function App() {
  const [tab, setTab] = useState<TabKey>('pay');
  const [apiUrl, setApiUrl] = useState(DEFAULT_API_URL);
  const [userId, setUserId] = useState('');

  // Lightweight Name + Email signup
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');

  const [account, setAccount] = useState<UserAccountSummary | null>(null);
  const [fundings, setFundings] = useState<FundingRecord[]>([]);
  const [transfers, setTransfers] = useState<BankTransferRecord[]>([]);
  const [banks, setBanks] = useState<NigerianBank[]>([]);
  const [healthSignals, setHealthSignals] = useState<AssetHealthSignal[]>([]);
  const [ngnPerUsdRate, setNgnPerUsdRate] = useState<number>(1360);
  const [healthHeadline, setHealthHeadline] = useState('');

  // Pay Bank + Smart Paste
  const [smartPasteInput, setSmartPasteInput] = useState('');
  const [bankCode, setBankCode] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [ngnAmount, setNgnAmount] = useState('');
  const [narration, setNarration] = useState('');
  const [lookupResult, setLookupResult] = useState<BankAccountLookupResult | null>(null);
  const [liveQuote, setLiveQuote] = useState<CheckoutQuoteResponse | null>(null);

  // Deposit tab
  const [fundUsdAmount, setFundUsdAmount] = useState('50');
  const [copiedAddr, setCopiedAddr] = useState(false);

  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [thenVsNow, setThenVsNow] = useState<ReceiptThenVsNow | null>(null);

  useEffect(() => {
    void (async () => {
      const saved = await getStoredSettings();
      setApiUrl(saved.apiUrl);
      if (saved.userId) setUserId(saved.userId);
    })();
  }, []);

  async function refreshAll(targetUserId = userId) {
    if (!targetUserId) return;
    setLoading(true);
    setError(null);
    try {
      const [accRes, guardRes, bankRes] = await Promise.all([
        spreeApi.getAccount(apiUrl, targetUserId),
        spreeApi.getHealthGuard(apiUrl),
        spreeApi.listBanks(apiUrl),
      ]);
      setAccount(accRes.account);
      setFundings(accRes.fundings);
      setTransfers(accRes.transfers);
      setHealthSignals(guardRes.signals);
      setNgnPerUsdRate(guardRes.ngnPerUsdRate);
      setHealthHeadline(guardRes.headline);
      setBanks(bankRes.banks);
      if (bankRes.banks.length > 0 && !bankRes.banks.some((b) => b.code === bankCode)) {
        const gtb = bankRes.banks.find((b) => /guaranty trust/i.test(b.name));
        setBankCode(gtb?.code ?? bankRes.banks[0].code);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to connect to Spree';
      if (/not found/i.test(msg)) {
        setUserId('');
        setAccount(null);
        setFundings([]);
        setTransfers([]);
        await saveStoredSettings({ userId: '' });
        return;
      }
      setError(msg);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!userId) return;
    void refreshAll(userId);
    const interval = setInterval(() => {
      void spreeApi
        .getAccount(apiUrl, userId)
        .then((res) => {
          setAccount(res.account);
          setFundings(res.fundings);
          setTransfers(res.transfers);
        })
        .catch(() => null);
    }, 8_000);
    return () => clearInterval(interval);
  }, [userId, apiUrl]);

  useEffect(() => {
    const amt = Number(ngnAmount);
    if (!userId || !Number.isFinite(amt) || amt <= 0) {
      setLiveQuote(null);
      return;
    }
    const timer = setTimeout(() => {
      void spreeApi
        .getQuote(apiUrl, amt)
        .then(setLiveQuote)
        .catch(() => null);
    }, 250);
    return () => clearTimeout(timer);
  }, [ngnAmount, userId, apiUrl]);

  useEffect(() => {
    if (!userId || !bankCode || !/^\d{10}$/.test(accountNumber.trim())) {
      setLookupResult(null);
      return;
    }
    void spreeApi
      .lookupAccount(apiUrl, { accountNumber: accountNumber.trim(), bankCode })
      .then((res) => {
        setLookupResult(res);
        setError(null);
      })
      .catch((err) => {
        setLookupResult(null);
        setError(err instanceof Error ? err.message : 'Could not verify account number');
      });
  }, [accountNumber, bankCode, userId, apiUrl]);

  async function handleSignup(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await spreeApi.signup(apiUrl, { fullName, email });
      setUserId(res.account.userId);
      setAccount(res.account);
      await saveStoredSettings({ userId: res.account.userId, apiUrl });
      setTab('deposit');
      setNotice('Your Spree wallet is live. Deposit USDC, USDT, or SOL anytime to start spending.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create your Spree account');
    } finally {
      setLoading(false);
    }
  }

  async function handleSendBankTransfer(e: React.FormEvent) {
    e.preventDefault();
    if (!userId || !lookupResult) return;
    const amt = Number(ngnAmount);
    if (!Number.isFinite(amt) || amt <= 0) return;
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const res = await spreeApi.sendTransfer(apiUrl, {
        userId,
        merchantName: lookupResult.accountName,
        channel: 'shop',
        bankCode: lookupResult.bankCode,
        accountNumber: lookupResult.accountNumber,
        ngnAmount: amt,
        narration: narration || `Spree payment to ${lookupResult.accountName}`,
      });
      setAccount(res.account);
      if (res.transfer.status === 'TRANSFER_SUCCESS') {
        setNotice(`₦${amt.toLocaleString()} delivered to ${lookupResult.accountName}.`);
        setAccountNumber('');
        setNgnAmount('');
        setSmartPasteInput('');
        setLookupResult(null);
      } else if (res.transfer.status === 'TRANSFER_PENDING') {
        setNotice(`₦${amt.toLocaleString()} is on the way to ${lookupResult.accountName}.`);
        setAccountNumber('');
        setNgnAmount('');
        setSmartPasteInput('');
        setLookupResult(null);
      } else {
        setError(res.transfer.failureReason || res.message);
      }
      await refreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Transfer could not be sent');
    } finally {
      setLoading(false);
    }
  }

  async function handleDemoDeposit() {
    if (!userId) return;
    const netUsd = Number(fundUsdAmount);
    if (!Number.isFinite(netUsd) || netUsd <= 0) return;
    setLoading(true);
    setError(null);
    try {
      const res = await spreeApi.claimDeposit(apiUrl, {
        userId,
        asset: 'USDC',
        netFundingUsd: netUsd,
        useDevnetDemo: true,
      });
      setAccount(res.account);
      setNotice(`Added $${res.funding.netFundingUsd.toFixed(2)} to your Spree balance.`);
      await refreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Deposit failed');
    } finally {
      setLoading(false);
    }
  }

  async function handleScanActiveTab() {
    if (typeof chrome === 'undefined' || !chrome.tabs) return;
    setError(null);
    setNotice(null);
    try {
      const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!activeTab?.id) return;
      chrome.tabs.sendMessage(activeTab.id, { type: 'SPREE_SCAN_PAGE' }, (resp) => {
        if (chrome.runtime.lastError || !resp?.ok || !resp?.detected) {
          setError('Open "Pay with Bank Transfer" on a checkout page first, or use Smart Paste.');
          return;
        }
        const d = resp.detected as {
          bankName: string;
          accountNumber: string;
          ngnAmount: number;
          merchantName: string;
        };
        const matched = banks.find(
          (b) =>
            b.name.toLowerCase().includes(d.bankName.toLowerCase()) ||
            d.bankName.toLowerCase().includes(b.name.toLowerCase())
        );
        if (matched) setBankCode(matched.code);
        setAccountNumber(d.accountNumber);
        setNgnAmount(String(d.ngnAmount));
        setNarration(`Spree payment to ${d.merchantName}`);
        setNotice(`Detected ₦${d.ngnAmount.toLocaleString()} · ${d.bankName}`);
      });
    } catch {
      setError('Unable to scan this tab.');
    }
  }

  function handleSmartPasteChange(raw: string) {
    setSmartPasteInput(raw);
    const parsed = parseNigerianVendorText(raw, banks);
    if (parsed.bankCode) setBankCode(parsed.bankCode);
    if (parsed.accountNumber) setAccountNumber(parsed.accountNumber);
    if (parsed.ngnAmount) setNgnAmount(String(parsed.ngnAmount));
    if (parsed.narration) setNarration(parsed.narration);
    if (parsed.accountNumber || parsed.ngnAmount || parsed.bankName) {
      setNotice(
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

  async function handleSignOut() {
    setUserId('');
    setAccount(null);
    setFundings([]);
    setTransfers([]);
    setNotice(null);
    setError(null);
    await saveStoredSettings({ userId: '' });
  }

  function copyDepositAddress() {
    if (!account) return;
    void navigator.clipboard.writeText(account.depositWalletAddress);
    setCopiedAddr(true);
    setTimeout(() => setCopiedAddr(false), 1800);
  }

  const feePreview = calculateFundingFee(Number(fundUsdAmount) || 0, 50, 0.1);
  const availableNgn = Math.round((account?.availableBalanceUsd ?? 0) * ngnPerUsdRate);
  const numericNgn = Number(ngnAmount || 0);
  const isBelowMin = ngnAmount.trim() !== '' && numericNgn < MIN_TRANSFER_NGN;
  const exceedsBalance =
    account !== null &&
    ((liveQuote !== null && liveQuote.usdEquivalent > account.availableBalanceUsd) ||
      (numericNgn > 0 && numericNgn > availableNgn));
  const amountValidationError = isBelowMin
    ? `Minimum transaction is ₦${MIN_TRANSFER_NGN.toLocaleString()}.`
    : exceedsBalance
      ? `Exceeds your Spree balance (₦${availableNgn.toLocaleString()} available).`
      : null;

  return (
    <div className="p-4 flex flex-col min-h-[600px] bg-[#09090B] text-white">
      {/* Brand Header */}
      <header className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2.5">
          <SpreeLogoMark size={32} />
          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-display text-[17px] font-bold tracking-tight text-white">
                spree
              </span>
              <span className="text-[9px] font-bold uppercase tracking-widest px-1.5 py-0.5 rounded-md bg-[#B8FF57]/12 text-[#B8FF57] border border-[#B8FF57]/25">
                NG
              </span>
            </div>
            <p className="text-[11px] text-zinc-500 leading-none mt-0.5">
              Spend crypto like cash
            </p>
          </div>
        </div>

        {userId && (
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => void refreshAll()}
              className="p-2 rounded-xl bg-white/[0.04] border border-white/[0.08] hover:bg-white/[0.08] transition cursor-pointer"
              title="Refresh balance"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-zinc-300 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={() => void handleSignOut()}
              className="p-2 rounded-xl bg-white/[0.04] border border-white/[0.08] hover:bg-red-500/15 hover:border-red-500/30 transition cursor-pointer"
              title="Sign out"
            >
              <LogOut className="w-3.5 h-3.5 text-zinc-400" />
            </button>
          </div>
        )}
      </header>

      {/* Alerts */}
      {error && (
        <div className="mb-3 rounded-2xl bg-red-500/10 border border-red-500/25 px-3.5 py-2.5 text-xs text-red-200 leading-relaxed">
          {error}
        </div>
      )}
      {notice && (
        <div className="mb-3 rounded-2xl bg-[#B8FF57]/10 border border-[#B8FF57]/25 px-3.5 py-2.5 text-xs text-[#DCFCA8] leading-relaxed">
          {notice}
        </div>
      )}

      {/* ONBOARDING: Sleek Dark Fintech Welcome */}
      {!userId ? (
        <div className="flex-1 flex flex-col justify-between gap-4">
          <form
            onSubmit={handleSignup}
            className="spree-hero-glow rounded-3xl border border-white/[0.09] p-5 space-y-4"
          >
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#B8FF57] bg-[#B8FF57]/10 border border-[#B8FF57]/20 px-2.5 py-1 rounded-full">
              <Zap className="w-3 h-3" /> Instant setup · No wallet connect
            </div>

            <div className="space-y-1.5">
              <h1 className="font-display text-[22px] font-bold tracking-tight leading-[1.15]">
                Pay any store or spot in Nigeria with Solana.
              </h1>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Get your personal Spree Solana deposit address in seconds. Fund from any exchange or
                wallet, then pay online checkouts, restaurants &amp; shops in one tap.
              </p>
            </div>

            <div className="space-y-2.5 pt-1">
              <div>
                <label className="block text-[11px] font-medium text-zinc-400 mb-1">
                  Your Name
                </label>
                <input
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Tunde Adeyemi"
                  required
                  className="w-full rounded-xl bg-black/50 border border-white/[0.1] px-3.5 py-2.5 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#B8FF57]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-zinc-400 mb-1">
                  Email Address
                </label>
                <input
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  type="email"
                  placeholder="you@email.com"
                  required
                  className="w-full rounded-xl bg-black/50 border border-white/[0.1] px-3.5 py-2.5 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#B8FF57]"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full mt-1 rounded-xl bg-[#B8FF57] text-[#09090B] py-3 text-xs font-bold tracking-tight hover:bg-[#c7ff78] active:scale-[0.99] transition cursor-pointer disabled:opacity-50"
              >
                {loading ? 'Creating your Spree wallet...' : 'Get Started with Spree →'}
              </button>
            </div>

            <div className="flex items-center justify-between text-[11px] text-zinc-500 pt-1">
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /> Auto-refund protected
              </span>
              <span>0.5% flat top-up fee</span>
            </div>
          </form>

          <CoinGeckoFooter />
        </div>
      ) : (
        <>
          {/* HERO BALANCE CARD */}
          <div className="spree-hero-glow rounded-3xl border border-white/[0.09] p-4 mb-3.5">
            <div className="flex items-center justify-between text-[11px] text-zinc-400">
              <span className="font-medium truncate max-w-[190px]">{account?.fullName}</span>
              <span className="font-mono-code text-[10px] px-2 py-0.5 rounded-full bg-white/[0.05] text-zinc-300 border border-white/[0.07]">
                $1 = ₦{ngnPerUsdRate.toLocaleString()}
              </span>
            </div>

            <div className="mt-2 flex items-baseline justify-between gap-2">
              <div className="font-display text-[32px] font-bold tracking-tight tabular-nums leading-none">
                ₦{availableNgn.toLocaleString()}
              </div>
              <span className="text-[11px] font-semibold text-[#B8FF57]">Available</span>
            </div>

            {(account?.reservedBalanceUsd ?? 0) > 0 && (
              <div className="mt-1.5 text-[11px] text-amber-300 tabular-nums">
                ₦{Math.round(account!.reservedBalanceUsd * ngnPerUsdRate).toLocaleString()} in transit
              </div>
            )}

            {/* Quick Action Pill Strip */}
            <div className="mt-3.5 grid grid-cols-3 gap-1.5">
              {[
                { key: 'pay', label: 'Pay', icon: Send },
                { key: 'deposit', label: 'Add Crypto', icon: ArrowDownLeft },
                { key: 'activity', label: 'Activity', icon: History },
              ].map(({ key, label, icon: Icon }) => {
                const active = tab === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setTab(key as TabKey)}
                    className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                      active
                        ? 'bg-[#B8FF57] text-[#09090B]'
                        : 'bg-white/[0.05] text-zinc-300 hover:bg-white/[0.09] border border-white/[0.06]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* TAB 1: PAY ANY STORE, RESTAURANT OR CHECKOUT */}
          {tab === 'pay' && (
            <form
              onSubmit={handleSendBankTransfer}
              className="rounded-3xl bg-[#121216] border border-white/[0.08] p-4 space-y-3 flex-1"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-xs font-bold tracking-tight text-white">
                  Instant Bank Pay
                </span>
                <button
                  type="button"
                  onClick={() => void handleScanActiveTab()}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-white/[0.06] text-[#B8FF57] border border-[#B8FF57]/25 hover:bg-[#B8FF57]/15 transition cursor-pointer"
                >
                  <ScanLine className="w-3 h-3" />
                  Scan Checkout
                </button>
              </div>

              {/* Smart Paste Command Bar */}
              <div className="rounded-2xl bg-black/40 border border-dashed border-white/[0.12] p-2.5 space-y-1.5">
                <div className="text-[10px] font-semibold text-[#B8FF57] inline-flex items-center gap-1">
                  <Sparkles className="w-3 h-3" /> Smart Paste · WhatsApp, IG or POS text
                </div>
                <input
                  value={smartPasteInput}
                  onChange={(e) => handleSmartPasteChange(e.target.value)}
                  placeholder='Paste "18,500 to 0123456789 GTBank — Buka"'
                  className="w-full rounded-lg bg-[#18181D] border border-white/[0.08] px-2.5 py-1.5 text-[11px] text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#B8FF57]"
                />
              </div>

              <div className="space-y-2.5">
                <div>
                  <label className="text-[11px] text-zinc-400">Bank</label>
                  <select
                    value={bankCode}
                    onChange={(e) => setBankCode(e.target.value)}
                    className="mt-1 w-full rounded-xl bg-[#1A1A20] border border-white/[0.09] px-3 py-2 text-xs text-white focus:outline-none focus:border-[#B8FF57]"
                  >
                    {banks.map((b) => (
                      <option key={b.code} value={b.code} className="bg-[#121216] text-white">
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] text-zinc-400">Account Number</label>
                    <input
                      value={accountNumber}
                      onChange={(e) =>
                        setAccountNumber(e.target.value.replace(/\D/g, '').slice(0, 10))
                      }
                      placeholder="0123456789"
                      maxLength={10}
                      required
                      className="mt-1 w-full rounded-xl bg-[#1A1A20] border border-white/[0.09] px-3 py-2 text-xs font-mono-code text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#B8FF57]"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-zinc-400">Amount (₦ · min 500)</label>
                    <input
                      type="number"
                      min={MIN_TRANSFER_NGN}
                      step="50"
                      value={ngnAmount}
                      onChange={(e) => setNgnAmount(e.target.value)}
                      placeholder="500+"
                      required
                      className="mt-1 w-full rounded-xl bg-[#1A1A20] border border-white/[0.09] px-3 py-2 text-xs font-display font-bold tabular-nums text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#B8FF57]"
                    />
                  </div>
                </div>

                {amountValidationError && (
                  <div className="rounded-xl bg-red-500/10 border border-red-500/25 px-3 py-2 text-[11px] font-medium text-red-200">
                    {amountValidationError}
                  </div>
                )}

                {lookupResult && (
                  <div className="rounded-xl bg-emerald-500/12 border border-emerald-500/25 px-3 py-2 text-[11px] font-semibold text-emerald-300 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{lookupResult.accountName}</span>
                  </div>
                )}

                {liveQuote && (
                  <div className="flex items-center justify-between px-1 text-[11px] text-zinc-400 tabular-nums">
                    <span>You spend ${liveQuote.usdEquivalent.toFixed(2)} USD</span>
                    <span className="text-zinc-500">
                      ~{liveQuote.assets.SOL.cryptoAmount.toFixed(4)} SOL
                    </span>
                  </div>
                )}

                <input
                  value={narration}
                  onChange={(e) => setNarration(e.target.value)}
                  placeholder="Optional note (e.g. Lunch, Groceries)"
                  className="w-full rounded-xl bg-[#1A1A20] border border-white/[0.09] px-3 py-2 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#B8FF57]"
                />
              </div>

              <button
                type="submit"
                disabled={loading || !lookupResult || !ngnAmount || Boolean(amountValidationError)}
                className="w-full rounded-xl bg-[#B8FF57] text-[#09090B] py-3 text-xs font-bold tracking-tight hover:bg-[#c7ff78] active:scale-[0.99] transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
              >
                {loading
                  ? 'Sending via Spree...'
                  : ngnAmount
                    ? `Pay ₦${Number(ngnAmount).toLocaleString()} with Spree`
                    : 'Pay with Spree'}
              </button>
            </form>
          )}

          {/* TAB 2: ADD CRYPTO TO GENERATED SOLANA ADDRESS */}
          {tab === 'deposit' && account && (
            <div className="space-y-3 flex-1">
              <div className="rounded-3xl bg-[#121216] border border-white/[0.08] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-display text-xs font-bold text-white">
                    Your Solana Deposit Address
                  </span>
                  <a
                    href={`https://explorer.solana.com/address/${account.depositWalletAddress}${
                      account.solanaNetwork === 'devnet' ? '?cluster=devnet' : ''
                    }`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[11px] text-zinc-400 hover:text-[#B8FF57] inline-flex items-center gap-0.5"
                  >
                    Explorer <ExternalLink className="w-3 h-3" />
                  </a>
                </div>

                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  Send <strong className="text-white">USDC, USDT, or SOL</strong> from Binance,
                  Bybit, Phantom, or any Solana wallet. Your balance updates automatically.
                </p>

                <button
                  type="button"
                  onClick={copyDepositAddress}
                  className="w-full text-left flex items-center gap-2.5 bg-black/55 border border-white/[0.1] hover:border-[#B8FF57]/50 rounded-2xl p-3 transition cursor-pointer"
                >
                  <code className="font-mono-code text-[11px] break-all flex-1 text-zinc-200 leading-relaxed">
                    {account.depositWalletAddress}
                  </code>
                  <span className="w-8 h-8 rounded-xl bg-white/[0.07] flex items-center justify-center shrink-0">
                    {copiedAddr ? (
                      <Check className="w-4 h-4 text-[#B8FF57]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 text-zinc-300" />
                    )}
                  </span>
                </button>

                <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/20 px-3 py-2.5 text-[11px] text-emerald-200 flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-[#B8FF57] animate-pulse shrink-0" />
                  <span>Auto-detecting deposits (~12s) · 0.5% flat fee</span>
                </div>

                {/* Live Asset Rates */}
                <div className="grid grid-cols-3 gap-1.5">
                  {(['USDC', 'USDT', 'SOL'] as SupportedAsset[]).map((asset) => {
                    const sig = healthSignals.find((s) => s.asset === asset);
                    return (
                      <div
                        key={asset}
                        className="rounded-xl bg-white/[0.03] border border-white/[0.07] p-2 text-center"
                      >
                        <div className="text-[11px] font-bold text-white">{asset}</div>
                        <div className="text-[10px] text-zinc-400 tabular-nums mt-0.5">
                          {sig ? `₦${sig.priceNgn.toLocaleString()}` : '...'}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {account.solanaNetwork === 'devnet' && (
                  <div className="pt-2 border-t border-white/[0.07] flex gap-1.5">
                    <input
                      type="number"
                      min="1"
                      value={fundUsdAmount}
                      onChange={(e) => setFundUsdAmount(e.target.value)}
                      className="w-20 rounded-xl bg-[#1A1A20] border border-white/[0.09] px-2.5 py-1.5 text-xs font-bold tabular-nums text-white"
                    />
                    <button
                      type="button"
                      onClick={() => void handleDemoDeposit()}
                      disabled={loading}
                      className="flex-1 rounded-xl bg-[#B8FF57] text-[#09090B] py-1.5 text-[11px] font-bold cursor-pointer"
                    >
                      Test Top-Up (${feePreview.netFundingUsd.toFixed(0)})
                    </button>
                  </div>
                )}
              </div>

              {healthHeadline && (
                <div className="rounded-2xl bg-[#121216] border border-white/[0.07] px-3.5 py-2.5 space-y-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#B8FF57] inline-flex items-center gap-1">
                    <Sparkles className="w-3 h-3" /> Market Health
                  </div>
                  <p className="text-[11px] text-zinc-400 leading-relaxed">{healthHeadline}</p>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: RECEIPTS & ACTIVITY */}
          {tab === 'activity' && (
            <div className="space-y-2 flex-1 overflow-y-auto max-h-[310px] pr-0.5">
              {thenVsNow && (
                <div className="rounded-2xl bg-[#B8FF57]/10 border border-[#B8FF57]/25 p-3 text-[11px] space-y-1">
                  <div className="flex justify-between font-bold text-[#B8FF57]">
                    <span>Then vs Now · {thenVsNow.merchantName}</span>
                    <button
                      onClick={() => setThenVsNow(null)}
                      className="text-zinc-300 underline cursor-pointer"
                    >
                      Close
                    </button>
                  </div>
                  <p className="text-zinc-200 leading-relaxed">{thenVsNow.plainEnglishSummary}</p>
                </div>
              )}

              {transfers.length === 0 && fundings.length === 0 && (
                <div className="rounded-3xl bg-[#121216] border border-white/[0.08] p-6 text-center space-y-1">
                  <div className="text-xs font-semibold text-zinc-300">No activity yet</div>
                  <div className="text-[11px] text-zinc-500">
                    Add crypto and pay any Nigerian store or account.
                  </div>
                </div>
              )}

              {transfers.map((t) => {
                const badge = formatStatusLabel(t.status);
                return (
                  <div
                    key={t.id}
                    className="rounded-2xl bg-[#121216] border border-white/[0.07] p-3 text-xs space-y-1.5"
                  >
                    <div className="flex justify-between items-center gap-2">
                      <span className="font-semibold text-white truncate">{t.accountName}</span>
                      <span className="font-display font-bold tabular-nums text-white shrink-0">
                        ₦{t.ngnAmount.toLocaleString()}
                      </span>
                    </div>
                    <div className="flex justify-between items-center text-[11px] text-zinc-400">
                      <span>
                        {t.bankName} · ${t.usdAmount.toFixed(2)}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${badge.style}`}>
                        {badge.label}
                      </span>
                    </div>
                    <button
                      onClick={() =>
                        void spreeApi.getThenVsNow(apiUrl, t.id).then(setThenVsNow).catch(() => null)
                      }
                      className="text-[11px] text-[#B8FF57] font-medium hover:underline cursor-pointer"
                    >
                      Compare SOL value: Then vs Now →
                    </button>
                  </div>
                );
              })}

              {fundings.map((f) => (
                <div
                  key={f.id}
                  className="rounded-2xl bg-[#121216] border border-white/[0.07] p-3 text-xs flex justify-between items-center"
                >
                  <div>
                    <div className="font-semibold text-white">Added {f.asset}</div>
                    <a
                      href={f.explorerUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[11px] text-zinc-400 hover:text-[#B8FF57] inline-flex items-center gap-0.5"
                    >
                      View receipt <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  </div>
                  <div className="text-right font-display font-bold text-[#B8FF57] tabular-nums">
                    +${f.netFundingUsd.toFixed(2)}
                  </div>
                </div>
              ))}
            </div>
          )}

          <CoinGeckoFooter />
        </>
      )}
    </div>
  );
}
