import React, { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Copy,
  ExternalLink,
  History,
  PlusCircle,
  RefreshCw,
  Send,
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
  ReceiptThenVsNow,
  SupportedAsset,
  UserAccountSummary,
} from '@spree/shared';
import { DEFAULT_API_URL, getStoredSettings, saveStoredSettings, spreeApi } from '../lib/api';

type TabKey = 'pay' | 'deposit' | 'activity';

function CoinGeckoFooter() {
  return (
    <div className="mt-4 pt-3 border-t border-stone-200/80 flex items-center justify-between text-[11px] text-stone-500">
      <span>Live NGN rates &amp; Solana pools</span>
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
  );
}

export default function App() {
  const [tab, setTab] = useState<TabKey>('pay');
  const [apiUrl, setApiUrl] = useState(DEFAULT_API_URL);
  const [userId, setUserId] = useState('');

  // Lightweight signup (Name + Email only — NO wallet connect, NO heavy KYC)
  const [fullName, setFullName] = useState('Chidi Okafor');
  const [email, setEmail] = useState('chidi@spree.ng');

  const [account, setAccount] = useState<UserAccountSummary | null>(null);
  const [fundings, setFundings] = useState<FundingRecord[]>([]);
  const [transfers, setTransfers] = useState<BankTransferRecord[]>([]);
  const [banks, setBanks] = useState<NigerianBank[]>([]);
  const [healthSignals, setHealthSignals] = useState<AssetHealthSignal[]>([]);
  const [ngnPerUsdRate, setNgnPerUsdRate] = useState<number>(1580);
  const [healthHeadline, setHealthHeadline] = useState('');

  // Pay Any Nigerian Shop / Restaurant / Supermarket / Bank Account
  const [smartPasteInput, setSmartPasteInput] = useState('');
  const [bankCode, setBankCode] = useState('058');
  const [accountNumber, setAccountNumber] = useState('');
  const [ngnAmount, setNgnAmount] = useState('15000');
  const [narration, setNarration] = useState('');
  const [lookupResult, setLookupResult] = useState<BankAccountLookupResult | null>(null);
  const [liveQuote, setLiveQuote] = useState<CheckoutQuoteResponse | null>(null);

  // Add Crypto to Generated Solana Deposit Wallet
  const [selectedAsset, setSelectedAsset] = useState<SupportedAsset>('USDC');
  const [fundUsdAmount, setFundUsdAmount] = useState('100');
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
      setError(err instanceof Error ? err.message : 'Unable to reach Spree API');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!userId) return;
    void refreshAll(userId);
    // Live auto-refresh every 8s so deposits & PAJ payouts reflect automatically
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
    if (!userId || !Number.isFinite(amt) || amt <= 0) return;
    const timer = setTimeout(() => {
      void spreeApi
        .getQuote(apiUrl, amt)
        .then(setLiveQuote)
        .catch(() => null);
    }, 250);
    return () => clearTimeout(timer);
  }, [ngnAmount, userId, apiUrl]);

  // Automatic Nomba Account Name Lookup whenever 10 digits are typed
  useEffect(() => {
    if (!userId || !/^\d{10}$/.test(accountNumber.trim())) {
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
        setError(err instanceof Error ? err.message : 'Account lookup failed');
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
      setNotice('Personal Solana deposit wallet generated! Send USDC, USDT, or SOL anytime to fund.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Signup failed');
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
        setNotice(`Sent ₦${amt.toLocaleString()} to ${lookupResult.accountName} (${res.transfer.nombaTxRef}).`);
        setAccountNumber('');
        setLookupResult(null);
      } else {
        setError(res.transfer.failureReason || res.message);
      }
      await refreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Transfer failed');
    } finally {
      setLoading(false);
    }
  }

  async function handleClaimDeposit(useDevnetDemo: boolean) {
    if (!userId) return;
    const netUsd = Number(fundUsdAmount);
    if (!Number.isFinite(netUsd) || netUsd <= 0) return;
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const res = await spreeApi.claimDeposit(apiUrl, {
        userId,
        asset: selectedAsset,
        netFundingUsd: netUsd,
        useDevnetDemo,
      });
      setAccount(res.account);
      setNotice(
        `Credited $${res.funding.netFundingUsd.toFixed(2)} (~₦${Math.round(
          res.funding.netFundingUsd * ngnPerUsdRate
        ).toLocaleString()}) to your balance. Fee $${res.funding.platformFeeUsd.toFixed(2)} routed to treasury.`
      );
      await refreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Deposit check failed');
    } finally {
      setLoading(false);
    }
  }

  async function handleScanActiveTab() {
    if (typeof chrome === 'undefined' || !chrome.tabs) {
      setError('Open the Spree extension popup inside Chrome to scan the active tab.');
      return;
    }
    setError(null);
    setNotice(null);
    try {
      const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!activeTab?.id) {
        setError('No active browser tab found.');
        return;
      }
      chrome.tabs.sendMessage(activeTab.id, { type: 'SPREE_SCAN_PAGE' }, (resp) => {
        if (chrome.runtime.lastError || !resp?.ok || !resp?.detected) {
          setError(
            'No Nigerian bank transfer modal detected on this tab yet. Open "Pay with Bank Transfer" on Paystack/Flutterwave/Korapay first, or enter the shop account below.'
          );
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
        setNotice(`Detected ${d.bankName} · ${d.accountNumber} (₦${d.ngnAmount.toLocaleString()}) from this tab!`);
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to scan active tab');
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
        `Smart Paste: ${[
          parsed.bankName,
          parsed.accountNumber,
          parsed.ngnAmount ? `₦${parsed.ngnAmount.toLocaleString()}` : null,
        ]
          .filter(Boolean)
          .join(' · ')}`
      );
    }
  }

  function copyDepositAddress() {
    if (!account) return;
    void navigator.clipboard.writeText(account.depositWalletAddress);
    setCopiedAddr(true);
    setTimeout(() => setCopiedAddr(false), 1800);
  }

  const feePreview = calculateFundingFee(Number(fundUsdAmount) || 0, 50, 0.1);
  const availableNgn = Math.round((account?.availableBalanceUsd ?? 0) * ngnPerUsdRate);

  return (
    <div className="p-4 flex flex-col min-h-[580px]">
      <header className="flex items-center justify-between mb-3.5">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-neutral-900 text-teal-400 flex items-center justify-center font-bold text-sm">
            S
          </div>
          <div>
            <h1 className="text-[15px] font-bold tracking-tight leading-none">Spree Nigeria</h1>
            <p className="text-[11px] text-stone-500 mt-0.5">
              Pay any shop, restaurant or checkout
            </p>
          </div>
        </div>
        {userId && (
          <button
            onClick={() => void refreshAll()}
            className="p-1.5 rounded-lg bg-white border border-stone-200 hover:bg-stone-50"
            title="Refresh live rates"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-stone-600 ${loading ? 'animate-spin' : ''}`} />
          </button>
        )}
      </header>

      {error && (
        <div className="mb-3 rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="mb-3 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-800">
          {notice}
        </div>
      )}

      {/* Lightweight Onboarding: Name + Email -> Generates Personal Solana Deposit Wallet */}
      {!userId ? (
        <div className="flex-1 flex flex-col justify-between">
          <form
            onSubmit={handleSignup}
            className="bg-white rounded-2xl border border-stone-200 p-4 space-y-3"
          >
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-teal-700 bg-teal-50 px-2.5 py-1 rounded-full">
              <ShieldCheck className="w-3.5 h-3.5" /> Name &amp; Email only · No wallet connect
            </div>
            <h2 className="text-base font-bold leading-snug">
              Spend Solana at any Nigerian shop, restaurant, or online store
            </h2>
            <p className="text-xs text-stone-600 leading-relaxed">
              We generate a dedicated Solana deposit wallet for you on signup. Transfer USDC, USDT,
              or SOL from any exchange or wallet — then pay any Nigerian bank account instantly via
              Nomba.
            </p>
            <div className="space-y-2">
              <input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Your full name (shown as transfer sender)"
                required
                className="w-full rounded-xl border border-stone-200 px-3 py-2 text-xs"
              />
              <input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                type="email"
                placeholder="Email for transfer receipts"
                required
                className="w-full rounded-xl border border-stone-200 px-3 py-2 text-xs"
              />
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-neutral-900 text-white py-2.5 text-xs font-semibold hover:bg-neutral-800 flex items-center justify-center gap-1.5"
              >
                <UserPlus className="w-3.5 h-3.5" />
                {loading ? 'Generating Solana Wallet...' : 'Create Spree Account'}
              </button>
            </div>
          </form>
          <CoinGeckoFooter />
        </div>
      ) : (
        <>
          {/* Spending Balance Card */}
          <div className="rounded-2xl bg-neutral-900 text-white p-3.5 mb-3">
            <div className="flex items-center justify-between text-[11px] text-stone-400">
              <span>{account?.fullName} · Spending Power</span>
              <span>₦{ngnPerUsdRate.toLocaleString()}/$1</span>
            </div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-2xl font-bold tabular-nums">
                ₦{availableNgn.toLocaleString()}
              </span>
              <span className="text-xs font-semibold text-teal-300 tabular-nums">
                ${(account?.availableBalanceUsd ?? 0).toFixed(2)} USD
              </span>
            </div>
          </div>

          {/* Tabs */}
          <nav className="grid grid-cols-3 gap-1 bg-stone-200/70 p-1 rounded-xl mb-3">
            {[
              { key: 'pay', label: 'Pay Bank', icon: Send },
              { key: 'deposit', label: 'Add Crypto', icon: PlusCircle },
              { key: 'activity', label: 'Receipts', icon: History },
            ].map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                onClick={() => setTab(key as TabKey)}
                className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                  tab === key
                    ? 'bg-white text-neutral-900 shadow-xs'
                    : 'text-stone-600 hover:text-neutral-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            ))}
          </nav>

          {/* TAB 1: PAY ANY NIGERIAN BANK / SHOP / RESTAURANT / SUPERMARKET */}
          {tab === 'pay' && (
            <form
              onSubmit={handleSendBankTransfer}
              className="bg-white rounded-2xl border border-stone-200 p-3.5 space-y-2.5 flex-1"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-bold flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-teal-700" />
                  Pay Any Nigerian Shop or Checkout
                </div>
                <button
                  type="button"
                  onClick={() => void handleScanActiveTab()}
                  className="text-[10px] font-semibold px-2 py-1 rounded-lg bg-teal-50 text-teal-800 border border-teal-200 hover:bg-teal-100 shrink-0"
                >
                  Scan Tab
                </button>
              </div>

              <div className="rounded-xl bg-stone-50 border border-dashed border-stone-300 p-2 space-y-1">
                <div className="text-[10px] font-bold text-teal-800 flex items-center gap-1">
                  <Sparkles className="w-3 h-3" /> Smart Paste (WhatsApp / IG / Shop)
                </div>
                <input
                  value={smartPasteInput}
                  onChange={(e) => handleSmartPasteChange(e.target.value)}
                  placeholder='Paste e.g. "Pay 18,500 to 0123456789 GTBank — Buka"'
                  className="w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-[11px]"
                />
              </div>

              <div>
                <label className="text-[11px] font-medium text-stone-600">Bank</label>
                <select
                  value={bankCode}
                  onChange={(e) => setBankCode(e.target.value)}
                  className="mt-0.5 w-full rounded-xl border border-stone-200 px-2.5 py-2 text-xs bg-white"
                >
                  {banks.map((b) => (
                    <option key={b.code} value={b.code}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[11px] font-medium text-stone-600">
                  10-Digit Account Number (NUBAN)
                </label>
                <input
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder="e.g. 0000000201"
                  maxLength={10}
                  required
                  className="mt-0.5 w-full rounded-xl border border-stone-200 px-3 py-2 text-xs font-mono"
                />
                {lookupResult && (
                  <div className="mt-1.5 rounded-lg bg-emerald-50 border border-emerald-200 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    {lookupResult.accountName}
                  </div>
                )}
              </div>

              <div>
                <label className="text-[11px] font-medium text-stone-600">Amount (₦ NGN)</label>
                <input
                  type="number"
                  min="100"
                  step="50"
                  value={ngnAmount}
                  onChange={(e) => setNgnAmount(e.target.value)}
                  required
                  className="mt-0.5 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm font-bold tabular-nums"
                />
                {liveQuote && (
                  <div className="mt-1 flex justify-between text-[11px] text-stone-500">
                    <span>Debited: ${liveQuote.usdEquivalent.toFixed(2)} USD</span>
                    <span>~{liveQuote.assets.SOL.cryptoAmount.toFixed(4)} SOL</span>
                  </div>
                )}
              </div>

              <input
                value={narration}
                onChange={(e) => setNarration(e.target.value)}
                placeholder="Note (e.g. Lunch at Buka Bistro)"
                className="w-full rounded-xl border border-stone-200 px-3 py-1.5 text-xs"
              />

              <button
                type="submit"
                disabled={loading || !lookupResult}
                className="w-full rounded-xl bg-teal-700 text-white py-2.5 text-xs font-semibold hover:bg-teal-800 disabled:opacity-50"
              >
                {loading
                  ? 'Sending via Nomba...'
                  : `Send ₦${Number(ngnAmount || 0).toLocaleString()} Transfer`}
              </button>
            </form>
          )}

          {/* TAB 2: ADD CRYPTO TO GENERATED SOLANA DEPOSIT WALLET */}
          {tab === 'deposit' && account && (
            <div className="space-y-2.5 flex-1">
              <div className="bg-white rounded-2xl border border-stone-200 p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span>Your Generated Solana Deposit Wallet</span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-teal-50 text-teal-800">
                    {account.solanaNetwork}
                  </span>
                </div>
                <p className="text-[11px] text-stone-500">
                  Send USDC, USDT, or SOL from Binance, Bybit, Phantom, or any wallet — no extension
                  wallet connect required.
                </p>
                <div className="flex items-center gap-1.5 bg-stone-50 border border-stone-200 rounded-xl p-2">
                  <code className="text-[10px] font-mono break-all flex-1 text-stone-800">
                    {account.depositWalletAddress}
                  </code>
                  <button
                    type="button"
                    onClick={copyDepositAddress}
                    className="p-1.5 rounded-lg bg-white border border-stone-200 hover:bg-stone-100 shrink-0"
                    title="Copy Solana address"
                  >
                    <Copy className="w-3.5 h-3.5 text-stone-700" />
                  </button>
                </div>
                {copiedAddr && (
                  <div className="text-[11px] text-teal-700 font-semibold">
                    Solana deposit address copied!
                  </div>
                )}
              </div>

              {healthSignals.length > 0 && (
                <div className="bg-teal-50/70 border border-teal-200/80 rounded-xl p-2.5 space-y-1">
                  <div className="flex items-center gap-1 text-[11px] font-bold text-teal-900">
                    <Sparkles className="w-3 h-3 text-teal-700" />
                    CoinGecko Peg &amp; Volatility Guard
                  </div>
                  <p className="text-[11px] text-teal-900/90 leading-snug">{healthHeadline}</p>
                </div>
              )}

              <div className="bg-white rounded-2xl border border-stone-200 p-3.5 space-y-2.5">
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-[11px] text-emerald-900 flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                  <span>
                    <strong>Auto-watching Solana</strong> for <strong>USDC, USDT &amp; SOL</strong> —
                    balance credits automatically (~12s) with a 0.5% fee (min $0.10).
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {(['USDC', 'USDT', 'SOL'] as SupportedAsset[]).map((asset) => {
                    const sig = healthSignals.find((s) => s.asset === asset);
                    return (
                      <div
                        key={asset}
                        className="rounded-xl border border-stone-200 bg-stone-50/70 p-2 text-center"
                      >
                        <div className="text-xs font-bold text-neutral-900">{asset}</div>
                        <div className="text-[10px] text-stone-500 tabular-nums mt-0.5">
                          {sig ? `₦${sig.priceNgn.toLocaleString()}` : '...'}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {account.solanaNetwork === 'devnet' && (
                  <div className="pt-1 border-t border-stone-200/80 space-y-2">
                    <div className="flex gap-1.5">
                      <input
                        type="number"
                        min="1"
                        value={fundUsdAmount}
                        onChange={(e) => setFundUsdAmount(e.target.value)}
                        className="w-24 rounded-xl border border-stone-200 px-2.5 py-1.5 text-xs font-bold tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() => void handleClaimDeposit(true)}
                        disabled={loading}
                        className="flex-1 rounded-xl bg-teal-700 text-white py-1.5 text-[11px] font-semibold hover:bg-teal-800"
                      >
                        Demo Devnet Deposit (${feePreview.netFundingUsd.toFixed(0)})
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: RECEIPTS */}
          {tab === 'activity' && (
            <div className="space-y-2 flex-1 overflow-y-auto max-h-[340px]">
              {thenVsNow && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-2.5 text-[11px] space-y-1">
                  <div className="flex justify-between font-bold text-amber-900">
                    <span>Then vs Now ({thenVsNow.merchantName})</span>
                    <button onClick={() => setThenVsNow(null)} className="underline">
                      Close
                    </button>
                  </div>
                  <p className="text-amber-900/90">{thenVsNow.plainEnglishSummary}</p>
                </div>
              )}

              {transfers.length === 0 && fundings.length === 0 && (
                <div className="bg-white rounded-2xl border border-stone-200 p-4 text-center text-xs text-stone-500">
                  No transfers yet. Deposit crypto and pay any Nigerian bank account!
                </div>
              )}

              {transfers.map((t) => (
                <div
                  key={t.id}
                  className="bg-white rounded-xl border border-stone-200 p-3 text-xs space-y-1"
                >
                  <div className="flex justify-between">
                    <span className="font-bold truncate pr-2">{t.accountName}</span>
                    <span className="font-bold tabular-nums shrink-0">
                      ₦{t.ngnAmount.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex justify-between text-[11px] text-stone-500">
                    <span>
                      {t.bankName} · ${t.usdAmount.toFixed(2)}
                    </span>
                    <span className="font-semibold text-teal-700">{t.status}</span>
                  </div>
                  <button
                    onClick={() =>
                      void spreeApi.getThenVsNow(apiUrl, t.id).then(setThenVsNow).catch(() => null)
                    }
                    className="text-[11px] text-teal-700 font-semibold hover:underline"
                  >
                    Compare SOL cost: Then vs Now →
                  </button>
                </div>
              ))}

              {fundings.map((f) => (
                <div
                  key={f.id}
                  className="bg-white rounded-xl border border-stone-200 p-3 text-xs flex justify-between items-center"
                >
                  <div>
                    <div className="font-semibold">Deposited {f.asset}</div>
                    <a
                      href={f.explorerUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[11px] text-teal-700 hover:underline inline-flex items-center gap-0.5"
                    >
                      Solana Explorer <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  </div>
                  <div className="text-right font-bold text-emerald-700 tabular-nums">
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
