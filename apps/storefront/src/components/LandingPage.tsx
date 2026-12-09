import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Chrome,
  Play,
  Sparkles,
  Zap,
} from 'lucide-react';
import { API_BASE } from '../lib/client';

interface LandingPageProps {
  onNavigate: (path: string) => void;
}

interface HeroStorePreset {
  id: string;
  chip: string;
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
    chip: 'Jumia · Paystack',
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
    chip: 'Chowdeck · Flutterwave',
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
    chip: 'Jiji · Korapay',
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
    chip: 'Konga · Monnify',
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

function FoldedNoteLogo({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="12 10 40 44" fill="none" aria-hidden="true">
      <path d="M16 26L38 14L48 26L26 38L16 26Z" fill="#B8FF57" />
      <path d="M16 38L38 26L48 38L26 50L16 38Z" fill="#FFFFFF" />
    </svg>
  );
}

function CoinGeckoPill() {
  return (
    <a
      href="https://www.coingecko.com/en/api"
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#15151B] border border-[#8DC63F]/40 hover:border-[#B8FF57] hover:bg-[#1B1B22] transition text-xs font-medium text-zinc-200"
    >
      <span className="w-2 h-2 rounded-full bg-[#8DC63F] shadow-[0_0_8px_rgba(141,198,63,0.9)] shrink-0" />
      <span>
        Data provided by <strong className="text-[#B8FF57] font-semibold">CoinGecko</strong>
      </span>
      <ArrowUpRight className="w-3.5 h-3.5 text-[#B8FF57]" />
    </a>
  );
}

const CHROME_WEB_STORE_URL =
  'https://chromewebstore.google.com/detail/spree/oepgblndfcmcjjapgfepgcgmfbbjnjjj';
const SUPPORT_TELEGRAM_URL = 'https://t.me/blockchainbardd';

export function LandingPage({ onNavigate }: LandingPageProps) {
  const rootRef = useRef<HTMLDivElement>(null);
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

  useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof IntersectionObserver === 'undefined') return;
    const targets = Array.from(root.querySelectorAll<HTMLElement>('[data-reveal]'));
    if (targets.length === 0) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.remove('spree-reveal-pending');
            entry.target.classList.add('spree-reveal-visible');
            io.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.05, rootMargin: '0px 0px 40px 0px' }
    );

    const vh = window.innerHeight || 900;
    for (const el of targets) {
      const rect = el.getBoundingClientRect();
      // Only animate elements currently below the viewport; anything already in view stays 100% solid
      if (rect.top > vh) {
        el.classList.add('spree-reveal', 'spree-reveal-pending');
        io.observe(el);
      } else {
        el.classList.add('spree-reveal', 'spree-reveal-visible');
      }
    }

    return () => io.disconnect();
  }, []);

  function triggerHeroPay() {
    setDemoPaid(true);
    setBurstKey((k) => k + 1);
    window.setTimeout(() => {
      setDemoPaid(false);
    }, 2600);
  }

  return (
    <div ref={rootRef} className="min-h-screen w-full overflow-x-hidden spree-grid-canvas text-white relative">
      {/* Top Sticky Obsidian Glass Nav */}
      <header className="sticky top-0 z-40 backdrop-blur-xl bg-[#09090B]/85 border-b border-white/[0.07]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <a
            href="#top"
            className="flex items-center gap-2.5 group"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          >
            <span className="transition-transform duration-300 group-hover:-rotate-6">
              <FoldedNoteLogo size={32} />
            </span>
            <span className="spree-wordmark spree-wordmark-split text-[18px]">SPREE</span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-xs font-semibold text-zinc-400">
            <a href="#how-it-works" className="hover:text-white transition">
              How it works
            </a>
            <a href="#wallet" className="hover:text-white transition">
              Wallet &amp; Rates
            </a>
            <a href="#platforms" className="hover:text-white transition">
              Platforms
            </a>
            <button
              type="button"
              onClick={() => onNavigate('/privacy')}
              className="hover:text-white transition cursor-pointer"
            >
              Privacy
            </button>
            <a
              href={SUPPORT_TELEGRAM_URL}
              target="_blank"
              rel="noreferrer"
              className="hover:text-[#B8FF57] transition"
            >
              Support
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('/demo')}
              className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-full bg-white/[0.06] border border-white/[0.1] hover:border-white/25 text-[11px] sm:text-xs font-semibold text-zinc-200 transition cursor-pointer"
            >
              <Play className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#B8FF57]" />
              <span>Demo</span>
            </button>
            <a
              href={CHROME_WEB_STORE_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-full bg-[#B8FF57] text-[#09090B] hover:bg-[#c8ff7a] active:scale-[0.98] text-[11px] sm:text-xs font-display font-extrabold tracking-tight transition cursor-pointer shadow-[0_0_24px_rgba(184,255,87,0.28)]"
            >
              <Chrome className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Add to Chrome</span>
              <span className="sm:hidden">Install</span>
            </a>
          </div>
        </div>
      </header>

      {/* HERO SECTION (Centered Composition Keeping SPREE Obsidian + Lime Colors) */}
      <section
        id="top"
        className="spree-hero-stage relative overflow-hidden border-b border-white/[0.08]"
      >
        {/* Subtle Sweeping Orbital Arcs Behind Centerpiece */}
        <svg
          className="pointer-events-none absolute inset-0 w-full h-full"
          viewBox="0 0 1440 760"
          fill="none"
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
        >
          <path
            d="M -120 620 Q 420 710 880 510 T 1560 220"
            stroke="rgba(184, 255, 87, 0.16)"
            strokeWidth="1.5"
          />
          <path
            d="M -60 720 Q 540 790 1040 590 T 1580 390"
            stroke="rgba(255, 255, 255, 0.07)"
            strokeWidth="1.2"
          />
          <circle
            cx="1320"
            cy="680"
            r="260"
            stroke="rgba(184, 255, 87, 0.10)"
            strokeWidth="1.2"
          />
          <circle
            cx="110"
            cy="690"
            r="220"
            stroke="rgba(255, 255, 255, 0.06)"
            strokeWidth="1.1"
          />
        </svg>

        <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 pt-12 sm:pt-16 lg:pt-20">
          {/* Strictly keep ONLY the 3-line headline text in hero */}
          <h1 className="spree-enter font-display text-center text-[36px] sm:text-[54px] lg:text-[66px] leading-[1.03] tracking-[-0.04em] font-extrabold text-white max-w-4xl mx-auto">
            <span className="block text-white/85 font-bold">Shop with crypto</span>
            <span className="block">on your favorite</span>
            <span className="block text-[#B8FF57]">platforms.</span>
          </h1>

          {/* Showcase Trio Rising From Bottom Edge (Left Polaroid + Center Rising Checkout + Right Polaroid) */}
          <div className="relative mt-10 sm:mt-14 pb-2 md:pb-0 flex items-end justify-center gap-3 sm:gap-6 lg:gap-8">
            {/* Left Tilted Polaroid Card: Solana Deposit Wallet */}
            <div className="hidden md:block w-[235px] lg:w-[270px] shrink-0 mb-5 -rotate-6 transition-transform duration-500 hover:-rotate-3">
              <div className="bg-white rounded-[18px] p-2.5 pb-3.5 shadow-[0_24px_60px_rgba(0,0,0,0.75)]">
                <div className="rounded-[12px] bg-[#0B0C0E] border border-zinc-800 p-4 text-white space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[9.5px] font-mono-code font-bold uppercase tracking-wider text-zinc-400">
                      Solana Mainnet
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-[#B8FF57] text-[#09090B] text-[9.5px] font-extrabold">
                      ~2s Credit
                    </span>
                  </div>
                  <div>
                    <div className="text-[10px] text-zinc-400">Spendable Balance</div>
                    <div className="font-display text-2xl font-extrabold tabular-nums">
                      <span className="text-[#B8FF57]">₦</span>182,400
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 pt-1">
                    {['USDC', 'USDT', 'SOL'].map((tok) => (
                      <div
                        key={tok}
                        className="rounded-lg bg-[#15181C] border border-white/[0.08] py-1.5 text-center"
                      >
                        <div className="text-[10px] font-brand font-extrabold text-[#B8FF57]">
                          {tok}
                        </div>
                        <div className="text-[8.5px] text-zinc-400">Instant</div>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="text-center text-[#09090B] font-display text-xs font-extrabold tracking-tight pt-2.5">
                  Fund once. Zero popups.
                </div>
              </div>
            </div>

            {/* Center Rising Checkout Showcase Frame */}
            <div className="spree-enter spree-enter-d1 w-full max-w-[360px] sm:max-w-[440px] lg:max-w-[490px] shrink-0 rounded-[28px] md:rounded-t-[34px] md:rounded-b-none bg-[#09090B] border-[3px] md:border-[4px] md:border-b-0 border-white/90 p-2.5 md:pb-0 shadow-[0_-10px_80px_rgba(184,255,87,0.18),0_25px_70px_rgba(0,0,0,0.9)]">
              <div className="rounded-[20px] md:rounded-t-[24px] md:rounded-b-none bg-[#F8F7F4] text-[#09090B] overflow-hidden">
                {/* Browser Top Bar */}
                <div className="bg-[#141418] px-4 py-2.5 flex items-center gap-2 border-b border-white/[0.08]">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#FF5F56]" />
                  <span className="w-2.5 h-2.5 rounded-full bg-[#FFBD2E]" />
                  <span className="w-2.5 h-2.5 rounded-full bg-[#27C93F]" />
                  <div className="ml-1.5 flex-1 truncate rounded-md bg-[#09090B] px-2.5 py-1 text-[10px] text-zinc-400 font-mono-code">
                    checkout.paystack.com
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-[#B8FF57] text-[#09090B] text-[9px] font-extrabold shrink-0">
                    SPREE
                  </span>
                </div>

                {/* Inner Merchant + SPREE Card Preview */}
                <div className="p-4 sm:p-5 pb-6 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-[9.5px] uppercase tracking-[0.12em] text-zinc-500 font-bold">
                        Paystack Checkout
                      </div>
                      <div className="font-display text-base sm:text-lg font-extrabold text-[#09090B]">
                        Jumia Nigeria
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-zinc-200 text-zinc-800 text-[10px] font-bold">
                      Bank Transfer
                    </span>
                  </div>

                  {/* Glowing Obsidian + Lime SPREE Card */}
                  <div className="rounded-2xl bg-[#09090B] border-2 border-[#B8FF57] p-4 text-white shadow-[0_14px_32px_rgba(9,9,11,0.28)]">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-1.5">
                        <FoldedNoteLogo size={20} />
                        <span className="spree-wordmark spree-wordmark-split text-[12px]">
                          SPREE
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#B8FF57]/15 border border-[#B8FF57]/40 text-[#B8FF57] text-[9.5px] font-bold">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#B8FF57]" />
                        1-Tap Ready
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between gap-2 my-2">
                      <div className="font-display text-2xl sm:text-3xl font-extrabold tabular-nums">
                        <span className="text-[#B8FF57]">₦</span>48,500
                      </div>
                      <div className="font-mono-code text-[10.5px] text-zinc-400">
                        ≈ {(48500 / ngnPerUsd).toFixed(2)} USDC
                      </div>
                    </div>
                    <a
                      href="#checkout-live"
                      className="mt-2 w-full rounded-xl py-2.5 bg-[#B8FF57] text-[#09090B] font-display text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 hover:bg-[#c8ff7a] transition"
                    >
                      Pay ₦48,500 Now
                      <ArrowRight className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Tilted Polaroid Card: Instant Naira Paid */}
            <div className="hidden md:block w-[235px] lg:w-[270px] shrink-0 mb-5 rotate-6 transition-transform duration-500 hover:rotate-3">
              <div className="bg-white rounded-[18px] p-2.5 pb-3.5 shadow-[0_24px_60px_rgba(0,0,0,0.75)]">
                <div className="rounded-[12px] bg-gradient-to-br from-[#142D08] to-[#09090B] border border-[#B8FF57]/35 p-4 text-white space-y-3">
                  <div className="flex items-center gap-2.5">
                    <span className="w-8 h-8 rounded-full bg-[#B8FF57] text-[#09090B] inline-flex items-center justify-center shrink-0">
                      <Check className="w-4 h-4 stroke-[3]" />
                    </span>
                    <div>
                      <div className="font-display text-sm font-extrabold leading-tight">
                        Paid in Naira
                      </div>
                      <div className="text-[9.5px] text-[#B8FF57] font-semibold">
                        Auto-confirmed order
                      </div>
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#09090B]/70 border border-white/[0.09] p-2.5 space-y-1.5 text-[10.5px]">
                    <div className="flex justify-between">
                      <span className="text-zinc-400">Merchant Gets</span>
                      <span className="font-bold text-[#B8FF57]">100% Exact</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-400">Rail</span>
                      <span className="font-bold text-white">NIBSS Instant</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-400">Receipts</span>
                      <span className="font-bold text-white">Instant Email</span>
                    </div>
                  </div>
                </div>
                <div className="text-center text-[#09090B] font-display text-xs font-extrabold tracking-tight pt-2.5">
                  Instant Naira settlement.
                </div>
              </div>
            </div>
          </div>

          {/* Mobile Compact Side Cards Strip (keeps mobile crisp without horizontal overflow) */}
          <div className="md:hidden grid grid-cols-2 gap-3 pb-7 pt-5 max-w-[360px] mx-auto">
            <div className="bg-white rounded-2xl p-1.5 pb-2 -rotate-2 shadow-xl">
              <div className="rounded-xl bg-[#0B0C0E] p-2.5 text-white">
                <span className="inline-block px-1.5 py-0.5 rounded-full bg-[#B8FF57] text-[#09090B] text-[8.5px] font-extrabold">
                  ~2s Credit
                </span>
                <div className="font-display text-base font-extrabold mt-1">
                  <span className="text-[#B8FF57]">₦</span>182,400
                </div>
                <div className="text-[9px] text-zinc-400">USDC · USDT · SOL</div>
              </div>
              <div className="text-center text-[#09090B] font-display text-[10px] font-extrabold pt-1.5">
                Zero popups
              </div>
            </div>
            <div className="bg-white rounded-2xl p-1.5 pb-2 rotate-2 shadow-xl">
              <div className="rounded-xl bg-[#112608] border border-[#B8FF57]/30 p-2.5 text-white">
                <span className="inline-flex items-center gap-1 text-[9px] font-bold text-[#B8FF57]">
                  <Check className="w-3 h-3 stroke-[3]" /> Paid
                </span>
                <div className="font-display text-base font-extrabold mt-1">100% Naira</div>
                <div className="text-[9px] text-zinc-300">Auto-confirmed</div>
              </div>
              <div className="text-center text-[#09090B] font-display text-[10px] font-extrabold pt-1.5">
                Exact transfer
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* MOVED HERO ELEMENTS + LIVE INTERACTIVE CHECKOUT SHOWCASE */}
      <section id="checkout-live" className="max-w-6xl mx-auto px-4 sm:px-6 pt-14 sm:pt-20 pb-16 sm:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
          {/* Left Column: Badges, Summary, Benefits & CTAs */}
          <div className="lg:col-span-6 min-w-0 space-y-6">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#B8FF57] text-[#09090B] text-[11px] font-extrabold uppercase tracking-[0.08em]">
                Chrome Extension
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#141418] border border-white/[0.1] text-[11px] font-semibold text-zinc-300">
                <span className="w-1.5 h-1.5 rounded-full bg-[#B8FF57] animate-pulse" />
                Live on Solana Mainnet
              </span>
            </div>

            <h2 className="font-display text-3xl sm:text-5xl font-extrabold tracking-[-0.03em] leading-[1.06] text-white">
              Pay any Naira checkout in <span className="text-[#B8FF57]">one tap.</span>
            </h2>

            <p className="text-[15px] sm:text-[18px] leading-relaxed text-zinc-400 max-w-xl">
              Spend crypto anywhere you&apos;d usually pay with Naira: Jumia, Jiji, Konga,
              Chowdeck, and any store using Paystack, Flutterwave, Korapay, or 25+ gateways.
            </p>

            <div className="space-y-2.5 pt-1">
              {[
                'Detects bank transfer checkouts automatically',
                'No wallet popups, no copy-pasting account numbers',
                'Auto-confirms your order right after transfer',
              ].map((point) => (
                <div key={point} className="flex items-center gap-2.5 text-[13.5px] sm:text-sm font-semibold text-zinc-100">
                  <span className="w-5 h-5 rounded-full bg-[#B8FF57] text-[#09090B] inline-flex items-center justify-center shrink-0">
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                  </span>
                  <span>{point}</span>
                </div>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 pt-2">
              <a
                href={CHROME_WEB_STORE_URL}
                target="_blank"
                rel="noreferrer"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-[#B8FF57] text-[#09090B] border-2 border-[#09090B] font-display text-sm font-extrabold tracking-tight hover:bg-[#c8ff7a] hover:-translate-y-0.5 active:translate-y-0 transition cursor-pointer shadow-[0_12px_36px_rgba(184,255,87,0.25)]"
              >
                <Chrome className="w-4 h-4" />
                Add SPREE to Chrome
                <ArrowRight className="w-4 h-4" />
              </a>
              <button
                type="button"
                onClick={() => onNavigate('/demo')}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl bg-[#141418] border border-white/[0.14] hover:border-[#B8FF57]/60 text-white font-display text-sm font-bold tracking-tight hover:-translate-y-0.5 transition cursor-pointer"
              >
                <Play className="w-4 h-4 text-[#B8FF57]" />
                Watch Product Demo
              </button>
            </div>
          </div>

          {/* Right Column: Interactive Browser Checkout + Floating SPREE Modal */}
          <div className="lg:col-span-6 min-w-0 relative">
            {/* Ambient Lime Glow Behind Browser */}
            <div
              className="pointer-events-none absolute inset-0 rounded-[40px] opacity-60 blur-3xl"
              style={{
                background:
                  'radial-gradient(circle at 70% 65%, rgba(184,255,87,0.22), transparent 60%)',
              }}
            />

            {/* Interactive Merchant Switcher */}
            <div className="relative z-10 flex flex-wrap gap-2 mb-3.5">
              {HERO_PRESETS.map((p, idx) => {
                const active = idx === presetIdx;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setPresetIdx(idx);
                      setDemoPaid(false);
                    }}
                    className={`px-3 py-1.5 rounded-full text-[11px] font-bold transition cursor-pointer ${
                      active
                        ? 'bg-[#B8FF57] text-[#09090B] shadow-[0_0_16px_rgba(184,255,87,0.3)]'
                        : 'bg-[#141418] text-zinc-400 border border-white/[0.1] hover:text-white hover:border-white/25'
                    }`}
                  >
                    {p.chip}
                  </button>
                );
              })}
            </div>

            {/* Browser Checkout Window */}
            <div className="relative z-10 bg-[#F8F7F4] text-[#09090B] rounded-[26px] border-2 border-white/[0.15] shadow-[0_30px_90px_rgba(0,0,0,0.7)] overflow-hidden">
              <div className="bg-[#141418] px-4 py-3 flex items-center gap-2 border-b border-white/[0.08]">
                <span className="w-2.5 h-2.5 rounded-full bg-[#FF5F56]" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#FFBD2E]" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#27C93F]" />
                <div className="ml-2 flex-1 truncate rounded-lg bg-[#09090B] px-3 py-1.5 text-[11px] text-zinc-400 font-mono-code">
                  {activePreset.url}
                </div>
              </div>

              <div className="p-5 sm:p-7 pb-6 sm:pb-28">
                <div className="flex items-start justify-between gap-3 mb-5">
                  <div>
                    <div className="text-[10.5px] uppercase tracking-[0.12em] text-zinc-500 font-bold">
                      {activePreset.gateway}
                    </div>
                    <div className="font-display text-xl font-extrabold text-[#09090B] mt-0.5">
                      {activePreset.storeName}
                    </div>
                    <div className="text-xs text-zinc-500">{activePreset.itemName}</div>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-zinc-200 text-zinc-800 text-[11px] font-bold shrink-0">
                    Bank Transfer
                  </span>
                </div>

                <div className="rounded-2xl bg-white border border-zinc-200 p-5">
                  <div className="text-[10.5px] uppercase tracking-[0.08em] text-zinc-500 font-bold">
                    Transfer exact amount
                  </div>
                  <div className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#09090B] mt-1 mb-4 tabular-nums">
                    ₦{activePreset.ngnAmount.toLocaleString()}
                  </div>
                  <div className="grid grid-cols-2 gap-4 pt-3.5 border-t border-zinc-100">
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                        Bank Name
                      </div>
                      <div className="text-sm font-bold text-[#09090B] mt-0.5">
                        {activePreset.bankName}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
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

            {/* Floating Interactive SPREE Checkout Modal */}
            <div className="spree-enter spree-enter-d3 relative sm:absolute sm:right-[-8px] sm:bottom-[-22px] mt-4 sm:mt-0 sm:w-[325px] z-20 bg-[#09090B] border-2 border-[#B8FF57] rounded-[24px] p-4 shadow-[0_26px_70px_rgba(0,0,0,0.9),0_0_0_1px_rgba(184,255,87,0.3)]">
              {/* Celebration 3D Naira Bill Burst */}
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
                  <span className="spree-wordmark spree-wordmark-split text-[13px]">SPREE</span>
                </div>
                <span className="relative inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#B8FF57]/15 border border-[#B8FF57]/35 text-[#B8FF57] text-[10.5px] font-bold">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#B8FF57]" />
                  {demoPaid ? 'Settled' : 'Detected'}
                </span>
              </div>

              <div className="rounded-2xl bg-[#131318] border border-white/[0.08] p-3.5 text-center mb-3">
                <div className="text-[11px] text-zinc-400 font-semibold truncate">
                  {activePreset.storeName} · {activePreset.bankName}
                </div>
                <div className="font-display text-[34px] font-extrabold tracking-tight leading-tight my-1 tabular-nums">
                  <span className="text-[#B8FF57]">₦</span>
                  {activePreset.ngnAmount.toLocaleString()}
                </div>
                <div className="font-mono-code text-[11px] text-zinc-400">
                  ≈ {usdAmount} USDC · Live CoinGecko rate
                </div>
              </div>

              <button
                type="button"
                onClick={triggerHeroPay}
                className={`relative w-full rounded-2xl py-3 text-sm font-display font-extrabold tracking-tight transition active:scale-[0.98] cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                  demoPaid
                    ? 'bg-emerald-400 text-[#09090B]'
                    : 'bg-[#B8FF57] text-[#09090B] hover:bg-[#c8ff7a]'
                }`}
              >
                {!demoPaid && (
                  <span className="spree-pulse-ring pointer-events-none absolute inset-0 rounded-2xl border-2 border-[#B8FF57]" />
                )}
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
              <div className="text-[10px] text-center text-zinc-500 mt-2">
                Click the button above to preview 1-tap checkout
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

      {/* 5-STEP HOW IT WORKS (2 Setup Steps + 3 Checkout Steps Balanced Bento) */}
      <section id="how-it-works" className="js-steps-section max-w-6xl mx-auto px-4 sm:px-6 py-20 sm:py-24">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#141418] border border-[#B8FF57]/35 text-[#B8FF57] text-xs font-bold mb-4">
            How SPREE Works
          </span>
          <h2 className="font-display text-3xl sm:text-5xl font-extrabold tracking-[-0.03em] text-white">
            Five steps from <span className="text-[#B8FF57]">signup</span> to confirmed.
          </h2>
          <p className="text-sm sm:text-base text-zinc-400 mt-3">
            Create your account, fund on Solana, then shop on your favorite platforms with one-tap
            bank transfer checkout.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-6 gap-5 sm:gap-6">
          {/* Step 01: Create your SPREE account */}
          <div data-reveal className="md:col-span-3 min-w-0 group rounded-[28px] bg-[#111115] border border-white/[0.1] hover:border-[#B8FF57]/50 p-4 flex flex-col gap-4 transition duration-300 hover:-translate-y-1.5">
            <div className="rounded-[20px] bg-[#B8FF57] border-2 border-[#09090B] overflow-hidden pt-3">
              <div className="px-3.5 pb-1">
                <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#09090B] text-[#B8FF57] text-[10px] font-extrabold tracking-wider">
                  STEP 01
                </span>
              </div>
              <svg viewBox="0 0 360 176" className="w-full h-[182px] block" fill="none" aria-hidden="true">
                <circle cx="44" cy="34" r="46" fill="#A6F53C" />
                <circle cx="322" cy="146" r="52" fill="#A6F53C" />
                <rect x="48" y="18" width="264" height="140" rx="18" fill="#FFFFFF" stroke="#09090B" strokeWidth="2.8" />
                {/* Mini SPREE badge inside signup card */}
                <g transform="translate(66 32) scale(0.45)">
                  <path d="M16 26L38 14L48 26L26 38L16 26Z" fill="#09090B" />
                  <path d="M16 38L38 26L48 38L26 50L16 38Z" fill="#7AD610" />
                </g>
                <text x="92" y="47" fill="#09090B" fontFamily="Unbounded,sans-serif" fontWeight="900" fontSize="12">
                  SPREE
                </text>
                <rect x="66" y="60" width="228" height="24" rx="8" fill="#F4F4F5" stroke="#D4D4D8" strokeWidth="1.5" />
                <text x="78" y="76" fill="#52525B" fontFamily="IBM Plex Mono,monospace" fontWeight="600" fontSize="10.5">
                  ada@email.com
                </text>
                {/* 6-digit OTP boxes */}
                {[0, 1, 2, 3, 4, 5].map((n) => (
                  <g key={n} transform={`translate(${66 + n * 39} 94)`}>
                    <rect width="33" height="32" rx="8" fill="#09090B" />
                    <text x="16.5" y="21" textAnchor="middle" fill="#B8FF57" fontFamily="IBM Plex Mono,monospace" fontWeight="700" fontSize="13">
                      {['4', '8', '2', '9', '1', '6'][n]}
                    </text>
                  </g>
                ))}
                <text x="180" y="145" textAnchor="middle" fill="#71717A" fontFamily="DM Sans,sans-serif" fontWeight="700" fontSize="9.5">
                  PASSWORDLESS 6-DIGIT EMAIL SIGN-IN
                </text>
              </svg>
            </div>
            <div className="px-2 pb-2">
              <h3 className="font-display text-xl font-extrabold text-white">
                Create your SPREE account
              </h3>
              <p className="text-sm text-zinc-400 mt-1.5 leading-relaxed">
                Enter your name and verify a 6-digit email code to get your permanent Solana deposit
                address instantly.
              </p>
            </div>
          </div>

          {/* Step 02: Fund SOL, USDC, or USDT on Solana */}
          <div data-reveal className="md:col-span-3 min-w-0 group rounded-[28px] bg-[#111115] border border-white/[0.1] hover:border-[#B8FF57]/50 p-4 flex flex-col gap-4 transition duration-300 hover:-translate-y-1.5">
            <div className="rounded-[20px] bg-[#B8FF57] border-2 border-[#09090B] overflow-hidden pt-3">
              <div className="px-3.5 pb-1">
                <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#09090B] text-[#B8FF57] text-[10px] font-extrabold tracking-wider">
                  STEP 02 · SOLANA NETWORK
                </span>
              </div>
              <svg viewBox="0 0 360 176" className="w-full h-[182px] block" fill="none" aria-hidden="true">
                <circle cx="316" cy="36" r="46" fill="#A6F53C" />
                <circle cx="42" cy="144" r="48" fill="#A6F53C" />
                <rect x="44" y="18" width="272" height="140" rx="18" fill="#FFFFFF" stroke="#09090B" strokeWidth="2.8" />
                {/* QR Square Left */}
                <rect x="64" y="36" width="84" height="84" rx="12" fill="#09090B" />
                <rect x="74" y="46" width="22" height="22" rx="3" fill="#B8FF57" />
                <rect x="79" y="51" width="12" height="12" rx="1.5" fill="#09090B" />
                <rect x="116" y="46" width="22" height="22" rx="3" fill="#FFFFFF" />
                <rect x="121" y="51" width="12" height="12" rx="1.5" fill="#09090B" />
                <rect x="74" y="88" width="22" height="22" rx="3" fill="#FFFFFF" />
                <rect x="79" y="93" width="12" height="12" rx="1.5" fill="#09090B" />
                <rect x="103" y="74" width="16" height="16" rx="3" fill="#B8FF57" />
                <rect x="123" y="96" width="14" height="14" rx="2" fill="#B8FF57" />
                {/* Token Badges + Instant Credit Right */}
                <text x="164" y="50" fill="#71717A" fontFamily="DM Sans,sans-serif" fontWeight="800" fontSize="9.5">
                  SUPPORTED ON SOLANA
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
                <g className="spree-float">
                  <rect x="164" y="94" width="136" height="32" rx="10" fill="#B8FF57" stroke="#09090B" strokeWidth="2.2" />
                  <text x="232" y="114" textAnchor="middle" fill="#09090B" fontFamily="Bricolage Grotesque,sans-serif" fontWeight="800" fontSize="13">
                    +₦182,400 Credited
                  </text>
                </g>
                <text x="180" y="144" textAnchor="middle" fill="#52525B" fontFamily="IBM Plex Mono,monospace" fontWeight="600" fontSize="9.5">
                  Solana Network Only · Credited in ~2s
                </text>
              </svg>
            </div>
            <div className="px-2 pb-2">
              <h3 className="font-display text-xl font-extrabold text-white">
                Fund SOL, USDC, or USDT
              </h3>
              <p className="text-sm text-zinc-400 mt-1.5 leading-relaxed">
                Send SOL, USDC, or USDT on the Solana network from any wallet or exchange to top up
                your balance in seconds.
              </p>
            </div>
          </div>

          {/* Step 03: Go to Payment */}
          <div data-reveal className="md:col-span-2 min-w-0 group rounded-[28px] bg-[#111115] border border-white/[0.1] hover:border-[#B8FF57]/50 p-4 flex flex-col gap-4 transition duration-300 hover:-translate-y-1.5">
            <div className="rounded-[20px] bg-[#B8FF57] border-2 border-[#09090B] overflow-hidden pt-3">
              <div className="px-3.5 pb-1">
                <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#09090B] text-[#B8FF57] text-[10px] font-extrabold tracking-wider">
                  STEP 03
                </span>
              </div>
              <svg viewBox="0 0 320 176" className="w-full h-[182px] block" fill="none" aria-hidden="true">
                <circle cx="42" cy="36" r="46" fill="#A6F53C" />
                <circle cx="288" cy="144" r="52" fill="#A6F53C" />
                <rect x="44" y="20" width="232" height="136" rx="18" fill="#FFFFFF" stroke="#09090B" strokeWidth="2.8" />
                <circle cx="64" cy="37" r="4" fill="#09090B" />
                <circle cx="77" cy="37" r="4" fill="#09090B" opacity="0.28" />
                <circle cx="90" cy="37" r="4" fill="#09090B" opacity="0.28" />
                <line x1="45" y1="50" x2="275" y2="50" stroke="#09090B" strokeWidth="2" />
                <rect x="62" y="64" width="38" height="34" rx="9" fill="#09090B" />
                <path d="M74 78h14l-1.5 11h-11L74 78z" fill="#B8FF57" />
                <rect x="110" y="69" width="84" height="9" rx="4.5" fill="#09090B" />
                <rect x="110" y="84" width="54" height="7" rx="3.5" fill="#A1A1AA" />
                <text x="256" y="82" textAnchor="end" fill="#09090B" fontFamily="Bricolage Grotesque,sans-serif" fontWeight="800" fontSize="14">
                  ₦48,500
                </text>
                <rect x="62" y="110" width="196" height="32" rx="10" fill="#09090B" />
                <text x="160" y="130" textAnchor="middle" fill="#B8FF57" fontFamily="Bricolage Grotesque,sans-serif" fontWeight="800" fontSize="12.5">
                  Proceed to Payment →
                </text>
                <g className="spree-float" transform="translate(226 122)">
                  <path d="M2 2L22 10L13 13L10 22L2 2Z" fill="#FFFFFF" stroke="#09090B" strokeWidth="2.4" strokeLinejoin="round" />
                </g>
              </svg>
            </div>
            <div className="px-2 pb-2">
              <h3 className="font-display text-xl font-extrabold text-white">Go to Payment</h3>
              <p className="text-sm text-zinc-400 mt-1.5 leading-relaxed">
                Shop on Jumia, Jiji, Konga, Chowdeck, or any store where you pay with Naira.
              </p>
            </div>
          </div>

          {/* Step 04: Pick Bank Transfer */}
          <div data-reveal className="md:col-span-2 min-w-0 group rounded-[28px] bg-[#111115] border border-white/[0.1] hover:border-[#B8FF57]/50 p-4 flex flex-col gap-4 transition duration-300 hover:-translate-y-1.5">
            <div className="rounded-[20px] bg-[#B8FF57] border-2 border-[#09090B] overflow-hidden pt-3">
              <div className="px-3.5 pb-1">
                <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#09090B] text-[#B8FF57] text-[10px] font-extrabold tracking-wider">
                  STEP 04 · IMPORTANT
                </span>
              </div>
              <svg viewBox="0 0 320 176" className="w-full h-[182px] block" fill="none" aria-hidden="true">
                <circle cx="282" cy="36" r="46" fill="#A6F53C" />
                <circle cx="38" cy="146" r="48" fill="#A6F53C" />
                <rect x="44" y="16" width="232" height="144" rx="18" fill="#FFFFFF" stroke="#09090B" strokeWidth="2.8" />
                <text x="64" y="39" fill="#09090B" fontFamily="Bricolage Grotesque,sans-serif" fontWeight="800" fontSize="12">
                  SELECT PAYMENT METHOD
                </text>
                <rect x="60" y="50" width="200" height="27" rx="9" fill="#F4F4F5" stroke="#E4E4E7" strokeWidth="1.5" />
                <text x="74" y="67.5" fill="#71717A" fontFamily="DM Sans,sans-serif" fontWeight="600" fontSize="11.5">
                  Pay with Card
                </text>
                <rect x="56" y="83" width="208" height="36" rx="11" fill="#09090B" />
                <circle cx="75" cy="101" r="9" fill="#B8FF57" />
                <path d="M71 101l3 3 5.5-5.5" stroke="#09090B" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                <text x="93" y="105" fill="#FFFFFF" fontFamily="Bricolage Grotesque,sans-serif" fontWeight="800" fontSize="12.5">
                  Pay with Bank Transfer
                </text>
                <rect x="60" y="125" width="200" height="24" rx="8" fill="#F4F4F5" stroke="#E4E4E7" strokeWidth="1.5" />
                <text x="74" y="140.5" fill="#71717A" fontFamily="DM Sans,sans-serif" fontWeight="600" fontSize="11">
                  Pay with USSD
                </text>
                <g className="spree-float" transform="translate(236 96)">
                  <path d="M2 2L22 10L13 13L10 22L2 2Z" fill="#B8FF57" stroke="#09090B" strokeWidth="2.4" strokeLinejoin="round" />
                </g>
              </svg>
            </div>
            <div className="px-2 pb-2">
              <h3 className="font-display text-xl font-extrabold text-white">Pick Bank Transfer</h3>
              <p className="text-sm text-zinc-400 mt-1.5 leading-relaxed">
                Choose &quot;Pay with Bank Transfer&quot; so the merchant displays a virtual transfer
                account.
              </p>
            </div>
          </div>

          {/* Step 05: Tap Pay with SPREE */}
          <div data-reveal className="md:col-span-2 min-w-0 group rounded-[28px] bg-[#111115] border border-white/[0.1] hover:border-[#B8FF57]/50 p-4 flex flex-col gap-4 transition duration-300 hover:-translate-y-1.5">
            <div className="rounded-[20px] bg-[#B8FF57] border-2 border-[#09090B] overflow-hidden pt-3">
              <div className="px-3.5 pb-1">
                <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#09090B] text-[#B8FF57] text-[10px] font-extrabold tracking-wider">
                  STEP 05
                </span>
              </div>
              <svg viewBox="0 0 320 176" className="w-full h-[182px] block" fill="none" aria-hidden="true">
                <circle cx="48" cy="40" r="46" fill="#A6F53C" />
                <circle cx="282" cy="134" r="54" fill="#A6F53C" />
                <rect x="28" y="18" width="208" height="106" rx="16" fill="#FFFFFF" stroke="#09090B" strokeWidth="2.6" />
                <text x="44" y="40" fill="#71717A" fontFamily="DM Sans,sans-serif" fontWeight="700" fontSize="9.5">
                  TRANSFER EXACT AMOUNT
                </text>
                <text x="44" y="61" fill="#09090B" fontFamily="Bricolage Grotesque,sans-serif" fontWeight="800" fontSize="19">
                  ₦48,500
                </text>
                <rect x="44" y="72" width="128" height="20" rx="6" fill="#F4F4F5" />
                <text x="52" y="85.5" fill="#09090B" fontFamily="IBM Plex Mono,monospace" fontWeight="600" fontSize="10.5">
                  0000000201 · Titan
                </text>
                <g className="spree-float">
                  <g transform="translate(184 36) rotate(-16)">
                    <rect width="32" height="17" rx="4" fill="#FFFFFF" stroke="#09090B" strokeWidth="2" />
                    <text x="16" y="12" textAnchor="middle" fill="#09090B" fontWeight="800" fontSize="9">₦</text>
                  </g>
                  <g transform="translate(226 22) rotate(12)">
                    <rect width="32" height="17" rx="4" fill="#09090B" stroke="#FFFFFF" strokeWidth="1.6" />
                    <text x="16" y="12" textAnchor="middle" fill="#B8FF57" fontWeight="800" fontSize="9">₦</text>
                  </g>
                </g>
                <g transform="translate(88 104)">
                  <rect x="0" y="0" width="208" height="52" rx="26" fill="#09090B" stroke="#FFFFFF" strokeWidth="2.5" />
                  <g transform="translate(16 11) scale(0.47)">
                    <path d="M16 26L38 14L48 26L26 38L16 26Z" fill="#B8FF57" />
                    <path d="M16 38L38 26L48 38L26 50L16 38Z" fill="#FFFFFF" />
                  </g>
                  <text x="52" y="21" fill="#A1A1AA" fontFamily="Unbounded,sans-serif" fontWeight="800" fontSize="7.5">
                    PAY WITH SPREE
                  </text>
                  <text x="52" y="39" fill="#B8FF57" fontFamily="Bricolage Grotesque,sans-serif" fontWeight="800" fontSize="15">
                    ₦
                  </text>
                  <text x="64" y="39" fill="#FFFFFF" fontFamily="Bricolage Grotesque,sans-serif" fontWeight="800" fontSize="16">
                    48,500
                  </text>
                  <circle cx="182" cy="26" r="14" fill="#B8FF57" />
                  <path d="M177 26h10m-4-4 4 4-4 4" stroke="#09090B" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                </g>
              </svg>
            </div>
            <div className="px-2 pb-2">
              <h3 className="font-display text-xl font-extrabold text-white">Tap Pay with SPREE</h3>
              <p className="text-sm text-zinc-400 mt-1.5 leading-relaxed">
                SPREE pops up automatically. Tap once to pay in Naira and auto-confirm your order.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* WALLET & LIVE RATES SECTION (CWS Asset 03 Standard, Interactive) */}
      <section id="wallet" className="js-wallet-section max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          {/* Left: Interactive SPREE Extension Popup Frame */}
          <div data-reveal className="lg:col-span-5 min-w-0 flex justify-center">
            <div className="w-full max-w-[390px] bg-[#09090B] border-2 border-white/[0.14] rounded-[30px] p-5 shadow-[0_30px_90px_rgba(0,0,0,0.8)] space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <FoldedNoteLogo size={30} />
                  <span className="spree-wordmark spree-wordmark-split text-[16px]">SPREE</span>
                </div>
                <div className="inline-flex bg-[#141418] border border-white/[0.1] rounded-full p-0.5">
                  {(['NGN', 'USDC'] as const).map((unit) => (
                    <button
                      key={unit}
                      type="button"
                      onClick={() => setWalletUnit(unit)}
                      className={`px-3 py-1 rounded-full text-[11px] font-extrabold transition cursor-pointer ${
                        walletUnit === unit
                          ? 'bg-[#B8FF57] text-[#09090B]'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      {unit}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl bg-[#131318] border border-white/[0.08] p-4">
                <div className="text-[11px] text-zinc-400 font-semibold">Available Balance</div>
                <div className="font-display text-3xl font-extrabold mt-0.5 tabular-nums">
                  {walletUnit === 'NGN' ? (
                    <>
                      <span className="text-[#B8FF57]">₦</span>182,400
                    </>
                  ) : (
                    <>
                      <span className="text-[#B8FF57]">$</span>134.12
                      <span className="text-sm text-zinc-400 ml-1.5 font-semibold">USDC</span>
                    </>
                  )}
                </div>
                <div className="font-mono-code text-[11px] text-zinc-500 mt-0.5">
                  {walletUnit === 'NGN' ? '134.12 USDC ready to spend' : '≈ ₦182,400 ready to spend'}
                </div>
              </div>

              {/* Animated QR Card */}
              <div className="rounded-2xl bg-[#131318] border border-white/[0.08] p-4 text-center">
                <div className="relative inline-block p-2.5 rounded-2xl bg-white border-2 border-[#B8FF57] overflow-hidden">
                  <div className="spree-scan-beam pointer-events-none absolute inset-x-1.5 h-1 rounded-full bg-[#B8FF57] shadow-[0_0_12px_#B8FF57]" />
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
                <div className="text-[11px] font-bold text-[#B8FF57] mt-2.5">
                  Solana Network Only · 1% fee
                </div>
                <div className="font-mono-code mt-2 px-3 py-2 rounded-xl bg-[#09090B] border border-white/[0.08] text-[11px] text-zinc-300">
                  2RhVxe2XqpMw...sshkmnfq3
                </div>
              </div>

              {/* Live Rate Board */}
              <div className="rounded-2xl bg-[#0B0B0E] border border-white/[0.1] overflow-hidden">
                <div className="px-3 py-2 bg-white/[0.03] border-b border-white/[0.07] flex items-center justify-between text-[10px] font-extrabold uppercase tracking-[0.12em]">
                  <span className="inline-flex items-center gap-1.5 text-zinc-400">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#B8FF57] animate-pulse" />
                    Live Rates
                  </span>
                  <span className="text-[#B8FF57]">Solana</span>
                </div>
                <div className="grid grid-cols-3 divide-x divide-white/[0.07] text-center py-3">
                  {(['USDC', 'USDT', 'SOL'] as const).map((asset) => (
                    <div key={asset} className="px-2">
                      <div className="text-[11px] font-brand font-extrabold text-white">{asset}</div>
                      <div className="font-display text-sm font-extrabold mt-1 tabular-nums">
                        <span className="text-[#B8FF57]">₦</span>
                        {rates[asset].toLocaleString()}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="spree-wordmark spree-wordmark-split text-[11px]">SPREE</span>
                <CoinGeckoPill />
              </div>
            </div>
          </div>

          {/* Right: Clean Consumer Copy & Tight Highlights */}
          <div className="lg:col-span-7 space-y-6">
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#B8FF57]/14 border border-[#B8FF57]/35 text-[#B8FF57] text-[11px] font-extrabold uppercase tracking-[0.08em]">
              Instant Solana Funding
            </span>

            <h2 className="font-display text-3xl sm:text-5xl font-extrabold tracking-[-0.03em] leading-[1.06] text-white">
              Fund once.
              <br />
              Spend on <span className="text-[#B8FF57]">any</span> Naira checkout.
            </h2>

            <p className="text-base sm:text-lg text-zinc-400 leading-relaxed max-w-xl">
              Send USDC, USDT, or SOL from any wallet or exchange.{' '}
              <span className="text-zinc-200 font-semibold">1% transaction fee.</span>
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2">
              {[
                {
                  icon: Zap,
                  title: 'Instant credit',
                  desc: 'Deposits land in seconds, ready to spend.',
                },
                {
                  icon: Sparkles,
                  title: 'Live NGN / USDC',
                  desc: 'Switch balance views anytime at live rates.',
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    data-reveal
                    className="rounded-2xl bg-[#111115] border border-white/[0.09] hover:border-[#B8FF57]/45 p-4 transition duration-300 hover:-translate-y-1"
                  >
                    <div className="flex items-center gap-2">
                      <Icon className="w-4 h-4 text-[#B8FF57] shrink-0" />
                      <div className="font-display text-base font-extrabold text-[#B8FF57]">
                        {item.title}
                      </div>
                    </div>
                    <p className="text-xs text-zinc-400 mt-1.5 leading-relaxed">
                      {item.desc}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* FINAL EDITORIAL CTA BANNER */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 pb-20">
        <div data-reveal className="relative rounded-[28px] sm:rounded-[32px] bg-[#B8FF57] text-[#09090B] border-2 border-[#09090B] p-6 sm:p-14 overflow-hidden shadow-[0_14px_0_#1c260e]">
          <div className="relative z-10 max-w-2xl space-y-5">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#09090B] text-[#B8FF57] text-[11px] font-extrabold uppercase tracking-[0.08em]">
              1-Tap Crypto Checkout
            </span>
            <h2 className="font-display text-3xl sm:text-5xl font-extrabold tracking-[-0.03em] leading-[1.04]">
              Spend crypto everywhere you need to.
            </h2>
            <p className="text-sm sm:text-base font-medium text-[#09090B]/80 max-w-xl leading-relaxed">
              We don&apos;t have to wait for TradFi to integrate crypto before we can use crypto to
              shop on their platforms.
            </p>
            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 pt-2">
              <a
                href={CHROME_WEB_STORE_URL}
                target="_blank"
                rel="noreferrer"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-[#09090B] text-[#B8FF57] font-display text-sm font-extrabold hover:bg-zinc-900 transition cursor-pointer"
              >
                <Chrome className="w-4 h-4" />
                Add SPREE to Chrome
                <ArrowRight className="w-4 h-4" />
              </a>
              <button
                type="button"
                onClick={() => onNavigate('/demo')}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl bg-white/80 hover:bg-white border-2 border-[#09090B] text-[#09090B] font-display text-sm font-extrabold transition cursor-pointer"
              >
                <Play className="w-4 h-4" />
                Watch Product Demo
              </button>
            </div>
          </div>

          {/* Decorative large watermark Folded Note */}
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
      <footer className="border-t border-white/[0.08] bg-[#070709]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <FoldedNoteLogo size={24} />
            <span className="spree-wordmark spree-wordmark-split text-sm">SPREE</span>
            <span className="text-xs text-zinc-500">spendingspree.xyz</span>
          </div>
          <div className="flex flex-wrap items-center justify-center sm:justify-end gap-x-5 gap-y-3 text-xs text-zinc-400">
            <button
              type="button"
              onClick={() => onNavigate('/demo')}
              className="hover:text-white transition cursor-pointer"
            >
              Product Demo
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/privacy')}
              className="hover:text-white transition cursor-pointer"
            >
              Privacy Policy
            </button>
            <a
              href={SUPPORT_TELEGRAM_URL}
              target="_blank"
              rel="noreferrer"
              className="hover:text-[#B8FF57] transition"
            >
              Support (@blockchainbardd)
            </a>
            <CoinGeckoPill />
          </div>
        </div>
      </footer>
    </div>
  );
}
