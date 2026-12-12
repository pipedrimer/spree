import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Chrome,
  Play,
  Zap,
} from 'lucide-react';
import { API_BASE } from '../lib/client';

interface LandingPageProps {
  onNavigate: (path: string) => void;
}

interface HeroStorePreset {
  id: string;
  label: string;
  url: string;
  gateway: string;
  storeName: string;
  itemName: string;
  bankName: string;
  accountNumber: string;
  ngnAmount: number;
}

const HERO_PRESETS: HeroStorePreset[] = [
  {
    id: 'jumia',
    label: 'Jumia / Paystack',
    url: 'https://checkout.paystack.com/jumia-ng',
    gateway: 'Paystack Checkout',
    storeName: 'Jumia Nigeria',
    itemName: 'Sony WH-1000XM5 Headphones',
    bankName: 'Paystack-Titan',
    accountNumber: '0000000201',
    ngnAmount: 48500,
  },
  {
    id: 'chowdeck',
    label: 'Chowdeck / Flutterwave',
    url: 'https://checkout.flutterwave.com/chowdeck',
    gateway: 'Flutterwave Checkout',
    storeName: 'Chowdeck Lagos',
    itemName: 'Jollof Bowl + Grilled Suya',
    bankName: 'Wema Bank',
    accountNumber: '8291044219',
    ngnAmount: 14200,
  },
  {
    id: 'jiji',
    label: 'Jiji / Korapay',
    url: 'https://checkout.korapay.com/jiji-boost',
    gateway: 'Korapay Checkout',
    storeName: 'Jiji Verified Store',
    itemName: 'Mechanical Keychron K2',
    bankName: 'Providus Bank',
    accountNumber: '9912048810',
    ngnAmount: 72000,
  },
  {
    id: 'konga',
    label: 'Konga / Monnify',
    url: 'https://sdk.monnify.com/konga-order',
    gateway: 'Monnify Checkout',
    storeName: 'Konga Express',
    itemName: 'Anker 65W GaN Charger',
    bankName: 'Moniepoint MFB',
    accountNumber: '5048192034',
    ngnAmount: 36000,
  },
];

const DESTINATIONS = [
  'Jumia',
  'Jiji',
  'Konga',
  'Chowdeck',
  'Bumpa',
  'Selar',
  'Mainstack',
  'Paystack Shop',
  'Air Peace',
  'Ibom Air',
];

const GATEWAYS = [
  'Paystack',
  'Flutterwave',
  'Korapay',
  'Monnify',
  'Squad',
  'Interswitch',
  'Remita',
  'OPay',
  'PalmPay',
  'SeerBit',
  'BudPay',
  'Fincra',
  'Payaza',
  'Hydrogen',
  'AlatPay',
];

const BURST_BILLS = [
  { tx: '-110px', ty: '-130px', rot: '-34deg', delay: '0ms', dark: false },
  { tx: '-55px', ty: '-155px', rot: '-14deg', delay: '35ms', dark: true },
  { tx: '12px', ty: '-165px', rot: '8deg', delay: '20ms', dark: false },
  { tx: '74px', ty: '-148px', rot: '26deg', delay: '50ms', dark: true },
  { tx: '126px', ty: '-118px', rot: '42deg', delay: '70ms', dark: false },
  { tx: '-135px', ty: '-72px', rot: '-48deg', delay: '40ms', dark: true },
  { tx: '-88px', ty: '-105px', rot: '-22deg', delay: '85ms', dark: false },
  { tx: '95px', ty: '-85px', rot: '32deg', delay: '65ms', dark: false },
  { tx: '142px', ty: '-54px', rot: '50deg', delay: '95ms', dark: true },
  { tx: '-26px', ty: '-122px', rot: '-8deg', delay: '110ms', dark: false },
  { tx: '42px', ty: '-118px', rot: '18deg', delay: '120ms', dark: true },
  { tx: '-105px', ty: '-36px', rot: '-38deg', delay: '100ms', dark: false },
];

function FoldedNoteLogo({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="12 10 40 44" fill="none" aria-hidden="true">
      <path d="M16 26L38 14L48 26L26 38L16 26Z" fill="#B8FF57" />
      <path d="M16 38L38 26L48 38L26 50L16 38Z" fill="#FFFFFF" />
    </svg>
  );
}

function SpreeWordmark({ className = 'text-[18px]' }: { className?: string }) {
  return (
    <span className={`spree-wordmark ${className}`}>
      <span className="text-[var(--accent)]">SP</span>
      <span className="text-white">REE</span>
    </span>
  );
}

function CoinGeckoAttribution() {
  return (
    <a
      href="https://www.coingecko.com/en/api"
      target="_blank"
      rel="noreferrer"
      className="min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-[var(--surface)] border border-[var(--line)] hover:border-[var(--accent)] transition text-xs font-medium text-zinc-200 cursor-pointer"
    >
      <span>
        Data provided by <strong className="text-[var(--accent)] font-semibold">CoinGecko</strong>
      </span>
      <ArrowUpRight className="w-3.5 h-3.5 text-[var(--accent)]" />
    </a>
  );
}

const CHROME_WEB_STORE_URL =
  'https://chromewebstore.google.com/detail/spree/oepgblndfcmcjjapgfepgcgmfbbjnjjj';
const SUPPORT_TELEGRAM_URL = 'https://t.me/blockchainbardd';

export function LandingPage({ onNavigate }: LandingPageProps) {
  const [presetIdx, setPresetIdx] = useState(0);
  const [demoPaid, setDemoPaid] = useState(false);
  const [burstKey, setBurstKey] = useState(0);
  const [walletUnit, setWalletUnit] = useState<'NGN' | 'USDC'>('NGN');
  const [rates, setRates] = useState({ USDC: 1435, USDT: 1435, SOL: 118520 });
  const [ngnPerUsd, setNgnPerUsd] = useState(1435);

  const activePreset = HERO_PRESETS[presetIdx];
  const usdAmount = (activePreset.ngnAmount / ngnPerUsd).toFixed(2);

  useEffect(() => {
    let alive = true;
    void fetch(`${API_BASE}/api/market/health-guard`)
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          data: {
            ngnPerUsdRate?: number;
            signals?: Array<{ asset: 'USDC' | 'USDT' | 'SOL'; priceNgn: number }>;
          } | null
        ) => {
          if (!alive || !data) return;
          if (data.ngnPerUsdRate && data.ngnPerUsdRate > 0) {
            setNgnPerUsd(data.ngnPerUsdRate);
          }
          if (Array.isArray(data.signals)) {
            const next = { USDC: 1360, USDT: 1360, SOL: 118520 };
            for (const s of data.signals) {
              if (s.asset in next && s.priceNgn > 0) {
                next[s.asset] = Math.round(s.priceNgn);
              }
            }
            setRates(next);
          }
        }
      )
      .catch(() => null);
    return () => {
      alive = false;
    };
  }, []);

  function triggerHeroPay() {
    setDemoPaid(true);
    setBurstKey((k) => k + 1);
    window.setTimeout(() => {
      setDemoPaid(false);
    }, 2600);
  }

  return (
    <div className="min-h-screen w-full overflow-x-hidden spree-grid-canvas text-[var(--text)] relative">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-40 bg-[var(--bg)]/95 border-b border-[var(--line)]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <a
            href="#top"
            aria-current="page"
            className="min-h-[44px] inline-flex items-center gap-2.5 cursor-pointer"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          >
            <FoldedNoteLogo size={32} />
            <SpreeWordmark className="text-[18px]" />
          </a>

          <nav aria-label="Primary" className="hidden md:flex items-center gap-6 text-sm font-medium text-[var(--text-muted)]">
            <a href="#how-it-works" className="min-h-[44px] inline-flex items-center px-1 hover:text-white transition cursor-pointer">
              How it works
            </a>
            <a href="#wallet" className="min-h-[44px] inline-flex items-center px-1 hover:text-white transition cursor-pointer">
              Wallet and rates
            </a>
            <a href="#platforms" className="min-h-[44px] inline-flex items-center px-1 hover:text-white transition cursor-pointer">
              Platforms
            </a>
            <button
              type="button"
              onClick={() => onNavigate('/privacy')}
              className="min-h-[44px] inline-flex items-center px-1 hover:text-white transition cursor-pointer"
            >
              Privacy
            </button>
            <a
              href={SUPPORT_TELEGRAM_URL}
              target="_blank"
              rel="noreferrer"
              className="min-h-[44px] inline-flex items-center px-1 hover:text-white transition cursor-pointer"
            >
              Support
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('/demo')}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--surface)] border border-[var(--line)] hover:border-zinc-500 text-xs font-semibold text-zinc-100 transition cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>Demo</span>
            </button>
            <a
              href={CHROME_WEB_STORE_URL}
              target="_blank"
              rel="noreferrer"
              className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--accent)] text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] active:scale-[0.98] text-xs font-display font-extrabold tracking-tight transition cursor-pointer"
            >
              <Chrome className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Add to Chrome</span>
              <span className="sm:hidden">Install</span>
            </a>
          </div>
        </div>
      </header>

      {/* HERO SECTION */}
      <section
        id="top"
        className="spree-hero-stage relative overflow-hidden border-b border-[var(--line)]"
      >
        <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 pt-12 sm:pt-16 lg:pt-20">
          <h1 className="spree-enter font-display text-center text-[31px] sm:text-[48px] lg:text-[56px] leading-[1.06] tracking-[-0.035em] font-extrabold text-white max-w-5xl mx-auto">
            <span className="block text-zinc-200 font-bold">Shop with crypto</span>
            <span className="block">on your favorite Nigerian ecommerce</span>
            <span className="block text-[var(--accent)]">platforms.</span>
          </h1>

          {/* Showcase Trio Rising From Bottom Edge */}
          <div className="relative mt-10 sm:mt-14 pb-2 md:pb-0 flex items-end justify-center gap-3 sm:gap-6 lg:gap-8">
            {/* Left Tilted Polaroid Card: Solana Deposit Wallet */}
            <div className="hidden md:block w-[235px] lg:w-[270px] shrink-0 mb-5 -rotate-6 transition-transform duration-200 hover:-rotate-3">
              <div className="bg-[var(--paper)] rounded-[18px] p-2.5 pb-3.5 shadow-[0_18px_40px_rgba(0,0,0,0.65)]">
                <div className="rounded-[12px] bg-[#0B0C0E] border border-zinc-800 p-4 text-white space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono-code font-bold text-[var(--text-muted)]">
                      Solana Mainnet
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-extrabold">
                      ~2s Credit
                    </span>
                  </div>
                  <div>
                    <div className="text-xs text-[var(--text-muted)]">Spendable Balance</div>
                    <div className="font-display text-2xl font-extrabold tabular-nums">
                      <span className="text-[var(--accent)]">₦</span>182,400
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 pt-1">
                    {['USDC', 'USDT', 'SOL'].map((tok) => (
                      <div
                        key={tok}
                        className="rounded-lg bg-[#15181C] border border-[var(--line)] py-1.5 text-center"
                      >
                        <div className="text-xs font-brand font-extrabold text-white">
                          {tok}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)]">Instant</div>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="text-center text-[#09090B] font-display text-xs font-extrabold tracking-tight pt-2.5">
                  Ready wherever you shop.
                </div>
              </div>
            </div>

            {/* Center Rising Checkout Phone Frame */}
            <div className="spree-enter spree-enter-d1 w-full max-w-[330px] sm:max-w-[360px] lg:max-w-[385px] shrink-0 rounded-[36px] md:rounded-t-[44px] md:rounded-b-none bg-[var(--surface)] border-[4px] md:border-[5px] md:border-b-0 border-white/90 p-3 pb-3 md:pb-0 shadow-[0_20px_50px_rgba(0,0,0,0.8)]">
              <div className="rounded-[26px] md:rounded-t-[32px] md:rounded-b-none bg-[var(--bg)] text-white overflow-hidden border border-[var(--line)]">
                <div className="px-6 pt-3 pb-2 flex items-center justify-between text-xs font-bold text-white">
                  <span>9:41</span>
                  <span className="w-16 h-4 rounded-full bg-black border border-[var(--line)]" />
                  <span className="text-zinc-200 font-mono-code text-xs">5G</span>
                </div>

                <div className="px-4 pt-2 pb-5 md:pb-7 space-y-3.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <FoldedNoteLogo size={22} />
                      <SpreeWordmark className="text-[13px]" />
                    </div>
                    <span className="text-xs font-mono-code font-bold text-zinc-200">
                      Live rate
                    </span>
                  </div>

                  <div className="rounded-2xl bg-[var(--surface)] border border-[var(--line)] p-4 text-center space-y-1.5">
                    <div className="text-xs text-[var(--text-muted)] font-semibold">
                      Bumpa Lagos Store
                    </div>
                    <div className="font-display text-3xl sm:text-[34px] font-extrabold tracking-tight tabular-nums">
                      <span className="text-[var(--accent)]">₦</span>28,500
                    </div>
                    <div className="font-mono-code text-xs text-[var(--text-muted)]">
                      ≈ {(28500 / ngnPerUsd).toFixed(2)} USDC in Naira
                    </div>
                  </div>

                  <a
                    href="#checkout-live"
                    className="min-h-[44px] w-full rounded-2xl py-3 bg-[var(--accent)] text-[var(--accent-ink)] font-display text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 hover:bg-[var(--accent-hover)] transition cursor-pointer"
                  >
                    Try Interactive Demo
                    <ArrowRight className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            </div>

            {/* Right Tilted Polaroid Card: Shopper Order Confirmed */}
            <div className="hidden md:block w-[235px] lg:w-[270px] shrink-0 mb-5 rotate-6 transition-transform duration-200 hover:rotate-3">
              <div className="bg-[var(--paper)] rounded-[18px] p-2.5 pb-3.5 shadow-[0_18px_40px_rgba(0,0,0,0.65)]">
                <div className="rounded-[12px] bg-[#102408] border border-[#2C5619] p-4 text-white space-y-3.5">
                  <div className="flex items-center gap-2.5">
                    <span className="w-8 h-8 rounded-full bg-[var(--accent)] text-[var(--accent-ink)] inline-flex items-center justify-center shrink-0">
                      <Check className="w-4 h-4 stroke-[3]" />
                    </span>
                    <div>
                      <div className="font-display text-sm font-extrabold leading-tight">
                        Order Confirmed
                      </div>
                      <div className="text-xs text-zinc-200 font-semibold">
                        Chowdeck, Ikeja
                      </div>
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#09090B] border border-[var(--line)] p-3 space-y-2 text-xs">
                    <div className="flex justify-between">
                      <span className="text-[var(--text-muted)]">Paid with</span>
                      <span className="font-bold text-white">USDC Balance</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[var(--text-muted)]">Total</span>
                      <span className="font-bold text-white tabular-nums">₦14,200</span>
                    </div>
                  </div>
                </div>
                <div className="text-center text-[#09090B] font-display text-xs font-extrabold tracking-tight pt-2.5">
                  Checkouts done in seconds.
                </div>
              </div>
            </div>
          </div>

          {/* Mobile Compact Side Cards Strip */}
          <div className="md:hidden grid grid-cols-2 gap-3 pb-7 pt-5 max-w-[360px] mx-auto">
            <div className="bg-[var(--paper)] rounded-2xl p-1.5 -rotate-2 shadow-xl">
              <div className="rounded-xl bg-[#0B0C0E] p-3 text-white h-full">
                <span className="inline-block px-2 py-0.5 rounded-full bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-extrabold">
                  ~2s Credit
                </span>
                <div className="font-display text-base font-extrabold mt-1.5 tabular-nums">
                  <span className="text-[var(--accent)]">₦</span>182,400
                </div>
                <div className="text-xs text-[var(--text-muted)] mt-0.5">USDC, USDT, SOL</div>
              </div>
            </div>
            <div className="bg-[var(--paper)] rounded-2xl p-1.5 rotate-2 shadow-xl">
              <div className="rounded-xl bg-[#102408] border border-[#2C5619] p-3 text-white h-full">
                <span className="inline-flex items-center gap-1 text-xs font-bold text-[var(--accent)]">
                  <Check className="w-3.5 h-3.5 stroke-[3]" /> Order Confirmed
                </span>
                <div className="font-display text-base font-extrabold mt-1.5 tabular-nums">
                  ₦14,200
                </div>
                <div className="text-xs text-zinc-200 mt-0.5">Chowdeck, Ikeja</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* LIVE INTERACTIVE CHECKOUT SHOWCASE */}
      <section id="checkout-live" className="max-w-6xl mx-auto px-4 sm:px-6 pt-16 sm:pt-24 pb-16 sm:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
          <div className="lg:col-span-6 min-w-0 space-y-6">
            <h2 className="font-display text-3xl sm:text-5xl font-extrabold tracking-[-0.03em] leading-[1.06] text-white">
              Pay any Naira checkout in <span className="text-[var(--accent)]">one tap.</span>
            </h2>

            <p className="text-base sm:text-lg leading-relaxed text-[var(--text-muted)] max-w-[60ch]">
              SPREE runs as a Chrome extension on Solana Mainnet. Spend crypto anywhere
              you&apos;d usually pay with Naira: Jumia, Jiji, Konga, Chowdeck, and any store
              using Paystack, Flutterwave, Korapay, or 25+ gateways.
            </p>

            <ul className="space-y-3 pt-1">
              {[
                'Detects bank transfer checkouts automatically',
                'No wallet popups, no copy-pasting account numbers',
                'Auto-confirms your order right after transfer',
              ].map((point) => (
                <li key={point} className="flex items-center gap-3 text-base font-medium text-zinc-100">
                  <span className="w-5 h-5 rounded-full bg-[var(--surface-2)] border border-[var(--line)] text-[var(--accent)] inline-flex items-center justify-center shrink-0">
                    <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                  </span>
                  <span>{point}</span>
                </li>
              ))}
            </ul>

            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 pt-2">
              <a
                href={CHROME_WEB_STORE_URL}
                target="_blank"
                rel="noreferrer"
                className="min-h-[44px] w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-[var(--accent)] text-[var(--accent-ink)] font-display text-sm font-extrabold tracking-tight hover:bg-[var(--accent-hover)] active:translate-y-0 transition cursor-pointer"
              >
                <Chrome className="w-4 h-4" />
                Add SPREE to Chrome
                <ArrowRight className="w-4 h-4" />
              </a>
              <button
                type="button"
                onClick={() => onNavigate('/demo')}
                className="min-h-[44px] w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl bg-[var(--surface)] border border-[var(--line)] hover:border-zinc-500 text-white font-display text-sm font-bold tracking-tight transition cursor-pointer"
              >
                <Play className="w-4 h-4 text-[var(--accent)]" />
                Watch Product Demo
              </button>
            </div>
          </div>

          <div className="lg:col-span-6 min-w-0 relative">
            {/* Merchant Switcher */}
            <div className="relative z-10 flex flex-wrap gap-2 mb-4" role="tablist" aria-label="Sample merchant checkouts">
              {HERO_PRESETS.map((p, idx) => {
                const active = idx === presetIdx;
                return (
                  <button
                    key={p.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setPresetIdx(idx);
                      setDemoPaid(false);
                    }}
                    className={`min-h-[44px] px-3.5 py-2 rounded-full text-xs font-bold transition cursor-pointer ${
                      active
                        ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                        : 'bg-[var(--surface)] text-[var(--text-muted)] border border-[var(--line)] hover:text-white hover:border-zinc-500'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>

            {/* Browser Checkout Window */}
            <div className="relative z-10 bg-[#F8F7F4] text-[#09090B] rounded-[24px] border border-[var(--line)] overflow-hidden">
              <div className="bg-[var(--surface)] px-4 py-3 flex items-center gap-2 border-b border-[var(--line)]">
                <span className="w-2.5 h-2.5 rounded-full bg-[#FF5F56]" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#FFBD2E]" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#27C93F]" />
                <div className="ml-2 flex-1 truncate rounded-lg bg-[var(--bg)] px-3 py-1.5 text-xs text-[var(--text-muted)] font-mono-code">
                  {activePreset.url}
                </div>
              </div>

              <div className="p-5 sm:p-7 pb-6 sm:pb-28">
                <div className="flex items-start justify-between gap-3 mb-5">
                  <div>
                    <div className="text-xs text-[var(--paper-muted)] font-bold">
                      {activePreset.gateway}
                    </div>
                    <div className="font-display text-xl font-extrabold text-[#09090B] mt-0.5">
                      {activePreset.storeName}
                    </div>
                    <div className="text-sm text-[var(--paper-muted)]">{activePreset.itemName}</div>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-zinc-200 text-zinc-900 text-xs font-bold shrink-0">
                    Bank Transfer
                  </span>
                </div>

                <div className="rounded-2xl bg-white border border-zinc-200 p-5">
                  <div className="text-xs text-[var(--paper-muted)] font-bold">
                    Transfer exact amount
                  </div>
                  <div className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#09090B] mt-1 mb-4 tabular-nums">
                    ₦{activePreset.ngnAmount.toLocaleString()}
                  </div>
                  <div className="grid grid-cols-2 gap-4 pt-3.5 border-t border-zinc-200">
                    <div>
                      <div className="text-xs font-semibold text-[var(--paper-muted)]">
                        Bank Name
                      </div>
                      <div className="text-sm font-bold text-[#09090B] mt-0.5">
                        {activePreset.bankName}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-[var(--paper-muted)]">
                        Account Number
                      </div>
                      <div className="font-mono-code text-sm font-bold text-[#09090B] mt-0.5">
                        {activePreset.accountNumber}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Interactive SPREE Checkout Modal */}
            <div className="relative sm:absolute sm:right-[-8px] sm:bottom-[-22px] mt-4 sm:mt-0 sm:w-[325px] z-20 bg-[var(--bg)] border-2 border-[var(--accent)] rounded-[22px] p-4 shadow-[0_24px_60px_rgba(0,0,0,0.85)]">
              {demoPaid && (
                <div
                  key={burstKey}
                  className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-30"
                  aria-hidden="true"
                >
                  {BURST_BILLS.map((b, i) => (
                    <span
                      key={i}
                      className="spree-bill-burst absolute inline-flex items-center justify-center w-11 h-6 rounded-md font-display text-xs font-extrabold border-2 shadow-lg"
                      style={
                        {
                          '--tx': b.tx,
                          '--ty': b.ty,
                          '--rot': b.rot,
                          animationDelay: b.delay,
                          backgroundColor: b.dark ? '#09090B' : '#B8FF57',
                          borderColor: b.dark ? '#B8FF57' : '#09090B',
                          color: b.dark ? '#B8FF57' : '#09090B',
                        } as React.CSSProperties
                      }
                    >
                      ₦
                    </span>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <FoldedNoteLogo size={24} />
                  <SpreeWordmark className="text-[13px]" />
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-[var(--surface-2)] border border-[var(--line)] text-zinc-200 text-xs font-bold">
                  {demoPaid ? 'Settled' : 'Detected'}
                </span>
              </div>

              <div className="rounded-2xl bg-[var(--surface)] border border-[var(--line)] p-3.5 text-center mb-3">
                <div className="text-xs text-[var(--text-muted)] font-semibold truncate">
                  {activePreset.storeName}, {activePreset.bankName}
                </div>
                <div className="font-display text-[32px] font-extrabold tracking-tight leading-tight my-1 tabular-nums">
                  <span className="text-[var(--accent)]">₦</span>
                  {activePreset.ngnAmount.toLocaleString()}
                </div>
                <div className="font-mono-code text-xs text-[var(--text-muted)]">
                  ≈ {usdAmount} USDC at live CoinGecko rate
                </div>
              </div>

              <button
                type="button"
                onClick={triggerHeroPay}
                className={`min-h-[44px] relative w-full rounded-2xl py-3 text-sm font-display font-extrabold tracking-tight transition active:scale-[0.98] cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                  demoPaid
                    ? 'bg-emerald-400 text-[#09090B]'
                    : 'bg-[var(--accent)] text-[var(--accent-ink)] hover:bg-[var(--accent-hover)]'
                }`}
              >
                {demoPaid ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    Order Confirmed!
                  </>
                ) : (
                  <>
                    Pay ₦{activePreset.ngnAmount.toLocaleString()} Now
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
              <div className="text-xs text-center text-[var(--text-muted)] mt-2">
                Press to preview 1-tap checkout
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* DUAL-ROW INFINITE MARQUEE: PLATFORMS & GATEWAYS */}
      <section
        id="platforms"
        className="border-y border-white/[0.07] bg-[#0C0C10]/80 py-9 overflow-hidden spree-marquee-wrap relative"
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 mb-5 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-zinc-400">
            Works anywhere you pay with Naira
          </span>
          <span className="text-[11px] font-mono-code text-[#B8FF57]">
            25+ Nigerian Payment Gateways Supported
          </span>
        </div>

        {/* Edge fade masks */}
        <div className="pointer-events-none absolute inset-y-0 left-0 w-16 sm:w-28 bg-gradient-to-r from-[#09090B] to-transparent z-10" />
        <div className="pointer-events-none absolute inset-y-0 right-0 w-16 sm:w-28 bg-gradient-to-l from-[#09090B] to-transparent z-10" />

        <div className="space-y-3">
          <div className="spree-marquee-left gap-3">
            {[...DESTINATIONS, ...DESTINATIONS].map((name, i) => (
              <span
                key={`d-${i}`}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#131318] border border-white/[0.09] text-xs font-display font-bold text-white whitespace-nowrap"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[#B8FF57]" />
                {name}
              </span>
            ))}
          </div>

          <div className="spree-marquee-right gap-3">
            {[...GATEWAYS, ...GATEWAYS].map((name, i) => (
              <span
                key={`g-${i}`}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/[0.03] border border-white/[0.07] text-xs font-semibold text-zinc-300 whitespace-nowrap"
              >
                {name}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* WORKFLOW STEPS */}
      <section id="how-it-works" className="max-w-6xl mx-auto px-4 sm:px-6 py-20 sm:py-24">
        <div className="max-w-2xl mb-12 space-y-3">
          <h2 className="font-display text-3xl sm:text-5xl font-extrabold tracking-[-0.03em] text-white">
            Five steps from signup to confirmed.
          </h2>
          <p className="text-base text-[var(--text-muted)] max-w-[58ch]">
            Create your account, fund on Solana, then shop on your favorite platforms with one-tap
            bank transfer checkout.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-6 gap-5 sm:gap-6">
          {/* Card 1 */}
          <div className="md:col-span-3 min-w-0 rounded-[24px] bg-[var(--surface)] border border-[var(--line)] p-4 flex flex-col gap-4">
            <div className="rounded-[18px] bg-[var(--accent)] border-2 border-[#09090B] overflow-hidden pt-3">
              <svg viewBox="0 0 360 176" className="w-full h-[182px] block" fill="none" aria-hidden="true">
                <rect x="48" y="18" width="264" height="140" rx="18" fill="#FFFFFF" stroke="#09090B" strokeWidth="2.8" />
                <g transform="translate(66 32) scale(0.45)">
                  <path d="M16 26L38 14L48 26L26 38L16 26Z" fill="#09090B" />
                  <path d="M16 38L38 26L48 38L26 50L16 38Z" fill="#7AD610" />
                </g>
                <text x="92" y="47" fill="#09090B" fontFamily="Unbounded,sans-serif" fontWeight="900" fontSize="12">
                  SPREE
                </text>
                <rect x="66" y="60" width="228" height="24" rx="8" fill="#F4F4F5" stroke="#D4D4D8" strokeWidth="1.5" />
                <text x="78" y="76" fill="#52525B" fontFamily="monospace" fontWeight="600" fontSize="10.5">
                  ada@email.com
                </text>
                {[0, 1, 2, 3, 4, 5].map((n) => (
                  <g key={n} transform={`translate(${66 + n * 39} 94)`}>
                    <rect width="33" height="32" rx="8" fill="#09090B" />
                    <text x="16.5" y="21" textAnchor="middle" fill="#B8FF57" fontFamily="monospace" fontWeight="700" fontSize="13">
                      {['4', '8', '2', '9', '1', '6'][n]}
                    </text>
                  </g>
                ))}
                <text x="180" y="145" textAnchor="middle" fill="#52525B" fontFamily="Onest,sans-serif" fontWeight="700" fontSize="10">
                  6-digit email sign-in
                </text>
              </svg>
            </div>
            <div className="px-2 pb-2">
              <h3 className="font-display text-xl font-extrabold text-white">
                Create your SPREE account
              </h3>
              <p className="text-base text-[var(--text-muted)] mt-1.5 leading-relaxed">
                Enter your name and verify a 6-digit email code to get your permanent Solana deposit
                address.
              </p>
            </div>
          </div>

          {/* Card 2 */}
          <div className="md:col-span-3 min-w-0 rounded-[24px] bg-[var(--surface)] border border-[var(--line)] p-4 flex flex-col gap-4">
            <div className="rounded-[18px] bg-[var(--accent)] border-2 border-[#09090B] overflow-hidden pt-3">
              <svg viewBox="0 0 360 176" className="w-full h-[182px] block" fill="none" aria-hidden="true">
                <rect x="44" y="18" width="272" height="140" rx="18" fill="#FFFFFF" stroke="#09090B" strokeWidth="2.8" />
                <rect x="64" y="36" width="84" height="84" rx="12" fill="#09090B" />
                <rect x="74" y="46" width="22" height="22" rx="3" fill="#B8FF57" />
                <rect x="79" y="51" width="12" height="12" rx="1.5" fill="#09090B" />
                <rect x="116" y="46" width="22" height="22" rx="3" fill="#FFFFFF" />
                <rect x="121" y="51" width="12" height="12" rx="1.5" fill="#09090B" />
                <rect x="74" y="88" width="22" height="22" rx="3" fill="#FFFFFF" />
                <rect x="79" y="93" width="12" height="12" rx="1.5" fill="#09090B" />
                <rect x="103" y="74" width="16" height="16" rx="3" fill="#B8FF57" />
                <rect x="123" y="96" width="14" height="14" rx="2" fill="#B8FF57" />
                <text x="164" y="50" fill="#52525B" fontFamily="Onest,sans-serif" fontWeight="800" fontSize="10">
                  Solana tokens
                </text>
                <g transform="translate(164 60)">
                  <rect width="46" height="24" rx="12" fill="#09090B" />
                  <text x="23" y="15.5" textAnchor="middle" fill="#B8FF57" fontFamily="Unbounded,sans-serif" fontWeight="800" fontSize="9">SOL</text>
                </g>
                <g transform="translate(215 60)">
                  <rect width="46" height="24" rx="12" fill="#09090B" />
                  <text x="23" y="15.5" textAnchor="middle" fill="#FFFFFF" fontFamily="Unbounded,sans-serif" fontWeight="800" fontSize="8.5">USDC</text>
                </g>
                <g transform="translate(266 60)">
                  <rect width="42" height="24" rx="12" fill="#09090B" />
                  <text x="21" y="15.5" textAnchor="middle" fill="#FFFFFF" fontFamily="Unbounded,sans-serif" fontWeight="800" fontSize="8.5">USDT</text>
                </g>
                <rect x="164" y="94" width="136" height="32" rx="10" fill="#B8FF57" stroke="#09090B" strokeWidth="2.2" />
                <text x="232" y="114" textAnchor="middle" fill="#09090B" fontFamily="Onest,sans-serif" fontWeight="800" fontSize="13">
                  +₦182,400 Credited
                </text>
                <text x="180" y="144" textAnchor="middle" fill="#52525B" fontFamily="monospace" fontWeight="600" fontSize="9.5">
                  Solana network, credited in ~2s
                </text>
              </svg>
            </div>
            <div className="px-2 pb-2">
              <h3 className="font-display text-xl font-extrabold text-white">
                Fund SOL, USDC, or USDT
              </h3>
              <p className="text-base text-[var(--text-muted)] mt-1.5 leading-relaxed">
                Send SOL, USDC, or USDT on Solana from any wallet or exchange to top up your
                balance in seconds.
              </p>
            </div>
          </div>

          {/* Card 3 */}
          <div className="md:col-span-2 min-w-0 rounded-[24px] bg-[var(--surface)] border border-[var(--line)] p-4 flex flex-col gap-4">
            <div className="rounded-[18px] bg-[var(--accent)] border-2 border-[#09090B] overflow-hidden pt-3">
              <svg viewBox="0 0 320 176" className="w-full h-[182px] block" fill="none" aria-hidden="true">
                <rect x="44" y="20" width="232" height="136" rx="18" fill="#FFFFFF" stroke="#09090B" strokeWidth="2.8" />
                <circle cx="64" cy="37" r="4" fill="#09090B" />
                <circle cx="77" cy="37" r="4" fill="#09090B" opacity="0.28" />
                <circle cx="90" cy="37" r="4" fill="#09090B" opacity="0.28" />
                <line x1="45" y1="50" x2="275" y2="50" stroke="#09090B" strokeWidth="2" />
                <rect x="62" y="64" width="38" height="34" rx="9" fill="#09090B" />
                <path d="M74 78h14l-1.5 11h-11L74 78z" fill="#B8FF57" />
                <rect x="110" y="69" width="84" height="9" rx="4.5" fill="#09090B" />
                <rect x="110" y="84" width="54" height="7" rx="3.5" fill="#71717A" />
                <text x="256" y="82" textAnchor="end" fill="#09090B" fontFamily="Onest,sans-serif" fontWeight="800" fontSize="14">
                  ₦48,500
                </text>
                <rect x="62" y="110" width="196" height="32" rx="10" fill="#09090B" />
                <text x="160" y="130" textAnchor="middle" fill="#B8FF57" fontFamily="Onest,sans-serif" fontWeight="800" fontSize="12.5">
                  Proceed to Payment →
                </text>
              </svg>
            </div>
            <div className="px-2 pb-2">
              <h3 className="font-display text-xl font-extrabold text-white">Go to Payment</h3>
              <p className="text-base text-[var(--text-muted)] mt-1.5 leading-relaxed">
                Shop on Jumia, Jiji, Konga, Chowdeck, or any store where you pay with Naira.
              </p>
            </div>
          </div>

          {/* Card 4 */}
          <div className="md:col-span-2 min-w-0 rounded-[24px] bg-[var(--surface)] border border-[var(--line)] p-4 flex flex-col gap-4">
            <div className="rounded-[18px] bg-[var(--accent)] border-2 border-[#09090B] overflow-hidden pt-3">
              <svg viewBox="0 0 320 176" className="w-full h-[182px] block" fill="none" aria-hidden="true">
                <rect x="44" y="16" width="232" height="144" rx="18" fill="#FFFFFF" stroke="#09090B" strokeWidth="2.8" />
                <text x="64" y="39" fill="#09090B" fontFamily="Onest,sans-serif" fontWeight="800" fontSize="12">
                  Select payment method
                </text>
                <rect x="60" y="50" width="200" height="27" rx="9" fill="#F4F4F5" stroke="#E4E4E7" strokeWidth="1.5" />
                <text x="74" y="67.5" fill="#52525B" fontFamily="Onest,sans-serif" fontWeight="600" fontSize="11.5">
                  Pay with Card
                </text>
                <rect x="56" y="83" width="208" height="36" rx="11" fill="#09090B" />
                <circle cx="75" cy="101" r="9" fill="#B8FF57" />
                <path d="M71 101l3 3 5.5-5.5" stroke="#09090B" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                <text x="93" y="105" fill="#FFFFFF" fontFamily="Onest,sans-serif" fontWeight="800" fontSize="12.5">
                  Pay with Bank Transfer
                </text>
                <rect x="60" y="125" width="200" height="24" rx="8" fill="#F4F4F5" stroke="#E4E4E7" strokeWidth="1.5" />
                <text x="74" y="140.5" fill="#52525B" fontFamily="Onest,sans-serif" fontWeight="600" fontSize="11">
                  Pay with USSD
                </text>
              </svg>
            </div>
            <div className="px-2 pb-2">
              <h3 className="font-display text-xl font-extrabold text-white">Pick Bank Transfer</h3>
              <p className="text-base text-[var(--text-muted)] mt-1.5 leading-relaxed">
                Choose “Pay with Bank Transfer” so the merchant displays a virtual transfer
                account.
              </p>
            </div>
          </div>

          {/* Card 5 */}
          <div className="md:col-span-2 min-w-0 rounded-[24px] bg-[var(--surface)] border border-[var(--line)] p-4 flex flex-col gap-4">
            <div className="rounded-[18px] bg-[var(--accent)] border-2 border-[#09090B] overflow-hidden pt-3">
              <svg viewBox="0 0 320 176" className="w-full h-[182px] block" fill="none" aria-hidden="true">
                <rect x="28" y="18" width="208" height="106" rx="16" fill="#FFFFFF" stroke="#09090B" strokeWidth="2.6" />
                <text x="44" y="40" fill="#52525B" fontFamily="Onest,sans-serif" fontWeight="700" fontSize="10">
                  Transfer exact amount
                </text>
                <text x="44" y="61" fill="#09090B" fontFamily="Onest,sans-serif" fontWeight="800" fontSize="19">
                  ₦48,500
                </text>
                <rect x="44" y="72" width="136" height="20" rx="6" fill="#F4F4F5" />
                <text x="52" y="85.5" fill="#09090B" fontFamily="monospace" fontWeight="600" fontSize="10">
                  0000000201 / Titan
                </text>
                <g transform="translate(88 104)">
                  <rect x="0" y="0" width="208" height="52" rx="26" fill="#09090B" stroke="#FFFFFF" strokeWidth="2.5" />
                  <g transform="translate(16 11) scale(0.47)">
                    <path d="M16 26L38 14L48 26L26 38L16 26Z" fill="#B8FF57" />
                    <path d="M16 38L38 26L48 38L26 50L16 38Z" fill="#FFFFFF" />
                  </g>
                  <text x="52" y="21" fill="#A1A1AA" fontFamily="Unbounded,sans-serif" fontWeight="800" fontSize="7.5">
                    PAY WITH SPREE
                  </text>
                  <text x="52" y="39" fill="#B8FF57" fontFamily="Onest,sans-serif" fontWeight="800" fontSize="15">
                    ₦
                  </text>
                  <text x="64" y="39" fill="#FFFFFF" fontFamily="Onest,sans-serif" fontWeight="800" fontSize="16">
                    48,500
                  </text>
                  <circle cx="182" cy="26" r="14" fill="#B8FF57" />
                  <path d="M177 26h10m-4-4 4 4-4 4" stroke="#09090B" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                </g>
              </svg>
            </div>
            <div className="px-2 pb-2">
              <h3 className="font-display text-xl font-extrabold text-white">Tap Pay with SPREE</h3>
              <p className="text-base text-[var(--text-muted)] mt-1.5 leading-relaxed">
                SPREE opens on the checkout page. Tap once to pay in Naira and auto-confirm your
                order.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* WALLET & LIVE RATES SECTION */}
      <section id="wallet" className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-5 min-w-0 flex justify-center">
            <div className="w-full max-w-[390px] bg-[var(--surface)] border border-[var(--line)] rounded-[24px] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <FoldedNoteLogo size={30} />
                  <SpreeWordmark className="text-[16px]" />
                </div>
                <div className="inline-flex bg-[var(--bg)] border border-[var(--line)] rounded-full p-0.5">
                  {(['NGN', 'USDC'] as const).map((unit) => (
                    <button
                      key={unit}
                      type="button"
                      onClick={() => setWalletUnit(unit)}
                      className={`min-h-[36px] px-3 py-1 rounded-full text-xs font-extrabold transition cursor-pointer ${
                        walletUnit === unit
                          ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                          : 'text-[var(--text-muted)] hover:text-white'
                      }`}
                    >
                      {unit}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl bg-[var(--bg)] border border-[var(--line)] p-4">
                <div className="text-xs text-[var(--text-muted)] font-semibold">Available Balance</div>
                <div className="font-display text-3xl font-extrabold mt-0.5 tabular-nums">
                  {walletUnit === 'NGN' ? (
                    <>
                      <span className="text-[var(--accent)]">₦</span>182,400
                    </>
                  ) : (
                    <>
                      <span className="text-[var(--accent)]">$</span>134.12
                      <span className="text-sm text-[var(--text-muted)] ml-1.5 font-semibold">USDC</span>
                    </>
                  )}
                </div>
                <div className="font-mono-code text-xs text-[var(--text-muted)] mt-1">
                  {walletUnit === 'NGN' ? '134.12 USDC ready to spend' : '≈ ₦182,400 ready to spend'}
                </div>
              </div>

              <div className="rounded-2xl bg-[var(--bg)] border border-[var(--line)] p-4 text-center">
                <div className="inline-block p-2.5 rounded-2xl bg-white border-2 border-[var(--accent)]">
                  <svg width="132" height="132" viewBox="0 0 21 21" shapeRendering="crispEdges" aria-hidden="true">
                    <rect width="21" height="21" fill="#FFFFFF" />
                    <path
                      d="M1 1h7v7H1zM2 2v5h5V2zM3 3h3v3H3zM13 1h7v7h-7zM14 2v5h5V2zM15 3h3v3h-3zM1 13h7v7H1zM2 14v5h5v-5zM3 15h3v3H3zM9 1h2v2H9zM9 5h1v2H9zM11 3h1v3h-1zM9 9h3v3H9zM1 9h2v2H1zM5 9h2v2H5zM13 9h2v1h-2zM17 9h3v2h-3zM9 14h2v2H9zM13 13h2v2h-2zM16 14h4v2h-4zM10 17h3v3h-3zM15 17h2v3h-2zM18 18h2v2h-2z"
                      fill="#09090B"
                    />
                    <rect x="8" y="8" width="5" height="5" rx="1" fill="#09090B" />
                    <path d="M9.1 10.3l1.5-.8.8.8-1.5.8-.8-.8z" fill="#B8FF57" />
                    <path d="M9.1 11.1l1.5-.8.8.8-1.5.8-.8-.8z" fill="#FFFFFF" />
                  </svg>
                </div>
                <div className="text-xs font-semibold text-zinc-200 mt-2.5">
                  Solana network, 1% fee
                </div>
                <div className="font-mono-code mt-2 px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--line)] text-xs text-zinc-200">
                  2RhVxe2XqpMw...sshkmnfq3
                </div>
              </div>

              <div className="rounded-2xl bg-[var(--bg)] border border-[var(--line)] overflow-hidden">
                <div className="px-3.5 py-2.5 bg-[var(--surface-2)] border-b border-[var(--line)] flex items-center justify-between text-xs font-bold">
                  <span className="text-zinc-200">Live Rates</span>
                  <span className="text-[var(--text-muted)]">Solana</span>
                </div>
                <div className="grid grid-cols-3 divide-x divide-[var(--line)] text-center py-3">
                  {(['USDC', 'USDT', 'SOL'] as const).map((asset) => (
                    <div key={asset} className="px-2">
                      <div className="text-xs font-brand font-extrabold text-white">{asset}</div>
                      <div className="font-display text-sm font-extrabold mt-1 tabular-nums text-white">
                        ₦{rates[asset].toLocaleString()}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <SpreeWordmark className="text-xs" />
                <CoinGeckoAttribution />
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-6">
            <h2 className="font-display text-3xl sm:text-5xl font-extrabold tracking-[-0.03em] leading-[1.06] text-white">
              Fund once.
              <br />
              Spend on <span className="text-[var(--accent)]">any</span> Naira checkout.
            </h2>

            <p className="text-base sm:text-lg text-[var(--text-muted)] leading-relaxed max-w-[56ch]">
              Send USDC, USDT, or SOL from any wallet or exchange.{' '}
              <span className="text-zinc-100 font-semibold">1% transaction fee.</span>
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div className="rounded-2xl bg-[var(--surface)] border border-[var(--line)] p-5">
                <div className="flex items-center gap-2">
                  <Zap className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  <h3 className="font-display text-base font-extrabold text-white">
                    2-second deposit credit
                  </h3>
                </div>
                <p className="text-sm text-[var(--text-muted)] mt-2 leading-relaxed">
                  Helius Mainnet webhooks detect incoming transfers and credit your balance right
                  away.
                </p>
              </div>
              <div className="rounded-2xl bg-[var(--surface)] border border-[var(--line)] p-5">
                <h3 className="font-display text-base font-extrabold text-white">
                  Live NGN and USDC views
                </h3>
                <p className="text-sm text-[var(--text-muted)] mt-2 leading-relaxed">
                  Switch between Naira and USDC balances anytime at live market rates.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FINAL CTA BANNER */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-4 pb-20">
        <div className="relative rounded-[24px] sm:rounded-[28px] bg-[var(--accent)] text-[var(--accent-ink)] p-6 sm:p-14 overflow-hidden">
          <div className="relative z-10 max-w-2xl space-y-5">
            <h2 className="font-display text-3xl sm:text-5xl font-extrabold tracking-[-0.03em] leading-[1.04]">
              Spend crypto everywhere you need to.
            </h2>
            <p className="text-base font-medium text-[#09090B]/85 max-w-[54ch] leading-relaxed">
              We don&apos;t have to wait for TradFi to integrate crypto before we can use crypto to
              shop on their platforms.
            </p>
            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 pt-2">
              <a
                href={CHROME_WEB_STORE_URL}
                target="_blank"
                rel="noreferrer"
                className="min-h-[44px] w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-[#09090B] text-[var(--accent)] font-display text-sm font-extrabold hover:bg-zinc-900 transition cursor-pointer"
              >
                <Chrome className="w-4 h-4" />
                Add SPREE to Chrome
                <ArrowRight className="w-4 h-4" />
              </a>
              <button
                type="button"
                onClick={() => onNavigate('/demo')}
                className="min-h-[44px] w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl bg-white hover:bg-zinc-100 border-2 border-[#09090B] text-[#09090B] font-display text-sm font-extrabold transition cursor-pointer"
              >
                <Play className="w-4 h-4" />
                Watch Product Demo
              </button>
            </div>
          </div>

          <svg
            width="280"
            height="280"
            viewBox="12 10 40 44"
            fill="none"
            className="pointer-events-none hidden md:block absolute -right-6 -bottom-10 opacity-15"
            aria-hidden="true"
          >
            <path d="M16 26L38 14L48 26L26 38L16 26Z" fill="#09090B" />
            <path d="M16 38L38 26L48 38L26 50L16 38Z" fill="#09090B" />
          </svg>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="border-t border-[var(--line)] bg-[var(--bg)]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <FoldedNoteLogo size={24} />
            <SpreeWordmark className="text-sm" />
            <span className="text-sm text-[var(--text-muted)]">spendingspree.xyz</span>
          </div>
          <div className="flex flex-wrap items-center justify-center sm:justify-end gap-x-5 gap-y-2 text-sm text-[var(--text-muted)]">
            <button
              type="button"
              onClick={() => onNavigate('/demo')}
              className="min-h-[44px] inline-flex items-center px-1 hover:text-white transition cursor-pointer"
            >
              Product Demo
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/privacy')}
              className="min-h-[44px] inline-flex items-center px-1 hover:text-white transition cursor-pointer"
            >
              Privacy Policy
            </button>
            <a
              href={SUPPORT_TELEGRAM_URL}
              target="_blank"
              rel="noreferrer"
              className="min-h-[44px] inline-flex items-center px-1 hover:text-white transition cursor-pointer"
            >
              Support
            </a>
            <CoinGeckoAttribution />
          </div>
        </div>
      </footer>
    </div>
  );
}
