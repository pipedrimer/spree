import React, { useEffect, useRef, useState } from 'react';
import {
  SpreeArrowLeftIcon as ArrowLeft,
  SpreeArrowRightIcon as ArrowRight,
  SpreeArrowUpRightIcon as ArrowUpRight,
  SpreeBankIcon as Building2,
  SpreeCheckIcon as Check,
  SpreeConfirmedIcon as CheckCircle2,
  SpreeChromeIcon as Chrome,
  SpreeCardIcon as CreditCard,
  SpreeMailIcon as Mail,
  SpreePauseIcon as Pause,
  SpreePlayIcon as Play,
  SpreeQrIcon as QrCode,
  SpreeReplayIcon as RotateCcw,
  SpreeBagIcon as ShoppingBag,
  SpreePhoneIcon as Smartphone,
  SpreeBrandNoteIcon as Sparkles,
} from './SpreeIcons';

const CHROME_WEB_STORE_URL =
  'https://chromewebstore.google.com/detail/spree/oepgblndfcmcjjapgfepgcgmfbbjnjjj';
const SUPPORT_TELEGRAM_URL = 'https://t.me/blockchainbardd';

const SCENE_DURATION = 5; // seconds per scene
const SCENES = [
  {
    id: 0,
    num: '01',
    short: 'Fund',
    title: 'Fund your SPREE balance',
    caption: 'Send USDC, USDT, or SOL to your permanent Solana address. Credited in seconds.',
  },
  {
    id: 1,
    num: '02',
    short: 'Shop',
    title: 'Shop any Nigerian store',
    caption: 'Browse Jumia, Jiji, Konga, Chowdeck, or any online checkout like normal.',
  },
  {
    id: 2,
    num: '03',
    short: 'Bank Transfer',
    title: 'Pick Bank Transfer',
    caption: 'Choose Bank Transfer at payment. SPREE detects the merchant checkout automatically.',
  },
  {
    id: 3,
    num: '04',
    short: 'Pay with SPREE',
    title: 'Tap Pay with SPREE',
    caption: 'Review the exact Naira total and 1% fee, then settle with one click.',
  },
  {
    id: 4,
    num: '05',
    short: 'Paid',
    title: 'Paid & receipt delivered',
    caption: 'Merchant order confirms automatically and your receipt lands in your inbox.',
  },
] as const;

const TOTAL_DURATION = SCENES.length * SCENE_DURATION; // 25s

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(t: number): number {
  const c = clamp01(t);
  return 1 - Math.pow(1 - c, 3);
}

function formatTimecode(sec: number): string {
  const whole = Math.max(0, Math.floor(sec));
  const m = Math.floor(whole / 60);
  const s = whole % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

function FoldedNoteLogo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="12 10 40 44" fill="none" aria-hidden="true">
      <path d="M16 26L38 14L48 26L26 38L16 26Z" fill="#B8FF57" />
      <path d="M16 38L38 26L48 38L26 50L16 38Z" fill="#FFFFFF" />
    </svg>
  );
}

function AnimatedCursor({
  xPct,
  yPct,
  clicking,
  visible,
}: {
  xPct: number;
  yPct: number;
  clicking: boolean;
  visible: boolean;
}) {
  if (!visible) return null;
  return (
    <div
      className="pointer-events-none absolute z-30 transition-opacity duration-200"
      style={{
        left: `${xPct}%`,
        top: `${yPct}%`,
        transform: `translate(-4px, -2px) scale(${clicking ? 0.86 : 1})`,
      }}
    >
      {clicking && (
        <span className="absolute -left-3 -top-3 w-8 h-8 rounded-full border-2 border-[#B8FF57] animate-ping opacity-80" />
      )}
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
        <path
          d="M4 3L19 11.5L12.2 13.4L9.2 20L4 3Z"
          fill="#B8FF57"
          stroke="#09090B"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

export function DemoFilmPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const [playing, setPlaying] = useState(true);
  const [timeSec, setTimeSec] = useState(0);
  const scrubberRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!playing) return;
    let rafId = 0;
    let lastTs = performance.now();

    const step = (now: number) => {
      const dt = Math.max(0, Math.min(0.1, (now - lastTs) / 1000));
      lastTs = now;
      setTimeSec((prev) => {
        const next = prev + dt;
        return next >= TOTAL_DURATION ? next % TOTAL_DURATION : Math.max(0, next);
      });
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [playing]);

  const safeTime = ((timeSec % TOTAL_DURATION) + TOTAL_DURATION) % TOTAL_DURATION;
  const sceneIdx = Math.max(0, Math.min(SCENES.length - 1, Math.floor(safeTime / SCENE_DURATION)));
  const localT = clamp01((safeTime - sceneIdx * SCENE_DURATION) / SCENE_DURATION); // 0 -> 1 inside current scene
  const currentScene = SCENES[sceneIdx] ?? SCENES[0];

  function jumpToScene(idx: number) {
    setTimeSec(idx * SCENE_DURATION + 0.02);
  }

  function handleScrubClick(e: React.MouseEvent<HTMLDivElement>) {
    const rect = scrubberRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const ratio = clamp01((e.clientX - rect.left) / rect.width);
    setTimeSec(ratio * TOTAL_DURATION);
  }

  // Scene 1: Balance count-up (₦0 -> ₦71,750 / 50.00 USDC)
  const s1Drop = easeOutCubic((localT - 0.14) / 0.32);
  const s1Count = easeOutCubic((localT - 0.42) / 0.36);
  const s1Credited = localT >= 0.44;
  const s1BalanceNgn = Math.round(71750 * s1Count);
  const s1BalanceUsd = (50 * s1Count).toFixed(2);

  // Scene 2: Cursor glides to "Proceed to Payment"
  const s2Move = easeOutCubic((localT - 0.18) / 0.42);
  const s2Clicking = localT >= 0.62 && localT <= 0.78;
  const s2Clicked = localT >= 0.66;

  // Scene 3: Cursor picks "Bank Transfer" -> account box + SPREE detection ring
  const s3Move = easeOutCubic((localT - 0.1) / 0.3);
  const s3Click = localT >= 0.4 && localT <= 0.52;
  const s3ShowAccount = localT >= 0.46;
  const s3Detected = localT >= 0.68;

  // Scene 4: Floating "Pay with SPREE" pill -> drawer opens -> Pay Now clicked
  const s4PillIn = easeOutCubic(localT / 0.2);
  const s4DrawerOpen = localT >= 0.34;
  const s4CursorMove = easeOutCubic((localT - 0.46) / 0.3);
  const s4PayClick = localT >= 0.78 && localT <= 0.92;

  // Scene 5: Paid burst + Merchant Order Confirmed + Email Receipt toast
  const s5Burst = easeOutCubic(localT / 0.35);
  const s5EmailIn = easeOutCubic((localT - 0.38) / 0.25);

  return (
    <div className="min-h-screen bg-[#09090B] text-white spree-grid-canvas flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-[#09090B]/85 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.05] border border-white/[0.1] text-xs font-semibold text-zinc-300 hover:text-white hover:border-white/25 transition cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Home</span>
            </button>
            <div className="flex items-center gap-2">
              <FoldedNoteLogo size={26} />
              <span className="spree-wordmark spree-wordmark-split text-sm">SPREE</span>
            </div>
          </div>

          <a
            href={CHROME_WEB_STORE_URL}
            target="_blank"
            rel="noreferrer"
            className="group inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-full bg-[#B8FF57] text-[#09090B] hover:bg-[#c8ff7a] text-[11px] sm:text-xs font-display font-extrabold tracking-tight transition shadow-[0_0_24px_rgba(184,255,87,0.28)]"
          >
            <Chrome className="w-3.5 h-3.5 spree-icon-chrome" />
            <span className="hidden sm:inline">Add to Chrome</span>
            <span className="sm:hidden">Install</span>
          </a>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6">
        {/* Compact Header */}
        <div className="text-center space-y-2.5 max-w-2xl mx-auto">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#B8FF57]/12 border border-[#B8FF57]/30 text-[#B8FF57] text-[11px] font-bold uppercase tracking-wider">
            <Sparkles className="w-3 h-3" />
            25-Second Product Walkthrough
          </span>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
            See how <span className="text-[#B8FF57]">SPREE</span> works in 5 steps.
          </h1>
          <p className="text-sm text-zinc-400">
            Fund once with Solana USDC, USDT, or SOL, then pay any Nigerian online bank-transfer
            checkout in one tap.
          </p>
        </div>

        {/* CINEMA MOTION-DESIGN PLAYER */}
        <div className="rounded-[28px] bg-[#101014] border border-white/[0.11] overflow-hidden shadow-[0_28px_80px_rgba(0,0,0,0.65)]">
          {/* 16:9 Stage */}
          <div className="relative w-full min-h-[430px] sm:min-h-0 sm:aspect-[16/9] bg-[#08080A] overflow-hidden flex items-center justify-center p-4 sm:p-8">
            {/* Subtle Ambient Radial Stage Light */}
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'radial-gradient(620px 360px at 50% 20%, rgba(184,255,87,0.12), transparent 65%), radial-gradient(460px 280px at 85% 88%, rgba(184,255,87,0.07), transparent 65%)',
              }}
            />

            {/* Top-left Scene Pill inside Film */}
            <div className="absolute top-3.5 left-3.5 sm:top-5 sm:left-5 z-20 flex items-center gap-2">
              <span className="px-2.5 py-1 rounded-full bg-[#B8FF57] text-[#09090B] font-mono-code text-[10px] sm:text-[11px] font-extrabold">
                {currentScene.num} / 05
              </span>
              <span className="px-2.5 py-1 rounded-full bg-black/70 border border-white/[0.1] text-[11px] font-semibold text-zinc-200 backdrop-blur-md">
                {currentScene.title}
              </span>
            </div>

            {/* SCENE 01: FUND BALANCE */}
            {sceneIdx === 0 && (
              <div className="relative z-10 w-full max-w-md flex flex-col items-center gap-4">
                <div className="w-full rounded-3xl bg-[#131318] border border-white/[0.1] p-5 shadow-2xl space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <FoldedNoteLogo size={24} />
                      <span className="spree-wordmark spree-wordmark-split text-sm">SPREE</span>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#B8FF57]/12 border border-[#B8FF57]/30 text-[10px] font-bold text-[#B8FF57]">
                      Solana Mainnet
                    </span>
                  </div>

                  {/* Animated Balance Hero */}
                  <div className="rounded-2xl bg-[#09090B] border border-white/[0.08] p-4 flex items-center justify-between">
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-zinc-500 font-semibold">
                        Spending Balance
                      </div>
                      <div className="font-display text-3xl font-extrabold tabular-nums mt-0.5">
                        <span className="text-[#B8FF57]">₦</span>
                        {s1BalanceNgn.toLocaleString()}
                      </div>
                      <div className="text-[11px] font-mono-code text-zinc-400 tabular-nums">
                        {s1BalanceUsd} USDC
                      </div>
                    </div>
                    <div
                      className="px-3 py-1.5 rounded-xl bg-[#B8FF57]/15 border border-[#B8FF57]/40 text-[11px] font-bold text-[#B8FF57] transition-all duration-300"
                      style={{
                        opacity: s1Credited ? 1 : 0,
                        transform: `translateY(${s1Credited ? 0 : 8}px)`,
                      }}
                    >
                      +50 USDC credited
                    </div>
                  </div>

                  {/* Deposit QR + Incoming Pulse */}
                  <div className="relative rounded-2xl bg-[#0D0D11] border border-white/[0.07] p-3.5 flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-xl bg-white text-[#09090B] flex items-center justify-center shrink-0">
                      <QrCode className="w-8 h-8" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] font-semibold text-white">
                        Permanent Solana Address
                      </div>
                      <div className="font-mono-code text-[10px] text-zinc-400 truncate">
                        Send USDC, USDT, or SOL from any wallet or exchange
                      </div>
                    </div>
                    {/* Flying deposit chip */}
                    <div
                      className="absolute right-4 px-2.5 py-1 rounded-full bg-[#B8FF57] text-[#09090B] text-[10px] font-extrabold shadow-lg"
                      style={{
                        opacity: s1Drop > 0.05 && !s1Credited ? 1 : 0,
                        transform: `translateY(${-38 + s1Drop * 38}px)`,
                      }}
                    >
                      50 USDC ↓
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* SCENE 02: SHOP ANY NIGERIAN STORE */}
            {sceneIdx === 1 && (
              <div className="relative z-10 w-full max-w-lg">
                <div className="rounded-3xl bg-[#131318] border border-white/[0.1] overflow-hidden shadow-2xl">
                  {/* Browser Chrome */}
                  <div className="px-4 py-2.5 bg-[#0C0C10] border-b border-white/[0.08] flex items-center justify-between gap-3">
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-zinc-700" />
                      <span className="w-2.5 h-2.5 rounded-full bg-zinc-700" />
                      <span className="w-2.5 h-2.5 rounded-full bg-zinc-700" />
                    </div>
                    <div className="flex-1 max-w-xs rounded-full bg-[#17171D] border border-white/[0.08] px-3 py-1 text-[11px] font-mono-code text-zinc-400 text-center truncate">
                      checkout.nigerian-store.ng
                    </div>
                    <div className="w-6 h-6 rounded-lg bg-[#B8FF57]/15 border border-[#B8FF57]/50 flex items-center justify-center">
                      <FoldedNoteLogo size={14} />
                    </div>
                  </div>

                  {/* Store Cart Body */}
                  <div className="p-5 sm:p-6 space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-11 h-11 rounded-2xl bg-white/[0.06] border border-white/[0.09] flex items-center justify-center text-[#B8FF57]">
                          <ShoppingBag className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="text-sm font-display font-bold text-white">
                            Online Store Checkout
                          </div>
                          <div className="text-[11px] text-zinc-400">
                            Jumia · Jiji · Konga · Chowdeck · Any Store
                          </div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[10px] text-zinc-500">Order Total</div>
                        <div className="font-display text-lg font-extrabold text-white tabular-nums">
                          ₦24,500
                        </div>
                      </div>
                    </div>

                    <div className="rounded-2xl bg-white/[0.03] border border-white/[0.07] p-3.5 flex items-center justify-between text-xs text-zinc-300">
                      <span>Express Delivery · Lagos</span>
                      <span className="text-[#B8FF57] font-semibold">Ready</span>
                    </div>

                    <div
                      className={`w-full rounded-2xl py-3.5 text-center text-sm font-display font-extrabold transition-all duration-200 ${
                        s2Clicked
                          ? 'bg-[#B8FF57] text-[#09090B] scale-[0.98]'
                          : 'bg-white text-[#09090B]'
                      }`}
                    >
                      {s2Clicked ? 'Opening Payment Options...' : 'Proceed to Payment'}
                    </div>
                  </div>
                </div>

                <AnimatedCursor
                  xPct={28 + s2Move * 30}
                  yPct={32 + s2Move * 48}
                  clicking={s2Clicking}
                  visible={localT > 0.12}
                />
              </div>
            )}

            {/* SCENE 03: PICK BANK TRANSFER */}
            {sceneIdx === 2 && (
              <div className="relative z-10 w-full max-w-lg">
                <div className="rounded-3xl bg-[#131318] border border-white/[0.1] p-5 sm:p-6 shadow-2xl space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                        Payment Gateway
                      </div>
                      <div className="font-display text-base font-bold text-white">
                        {s3ShowAccount ? 'Pay with Bank Transfer' : 'Select Payment Method'}
                      </div>
                    </div>
                    <div className="font-display text-lg font-extrabold text-white tabular-nums">
                      ₦24,500
                    </div>
                  </div>

                  {!s3ShowAccount ? (
                    <div className="space-y-2.5">
                      <div className="rounded-2xl bg-white/[0.03] border border-white/[0.07] px-4 py-3 flex items-center gap-3 text-xs text-zinc-400">
                        <CreditCard className="w-4 h-4" />
                        <span>Pay with Card</span>
                      </div>
                      <div
                        className={`rounded-2xl px-4 py-3.5 flex items-center justify-between text-xs font-bold transition-all ${
                          s3Click
                            ? 'bg-[#B8FF57]/20 border-2 border-[#B8FF57] text-white scale-[0.99]'
                            : 'bg-white/[0.05] border border-white/[0.12] text-white'
                        }`}
                      >
                        <span className="flex items-center gap-3">
                          <Building2 className="w-4 h-4 text-[#B8FF57]" />
                          <span>Pay with Bank Transfer</span>
                        </span>
                        <span className="text-[10px] text-[#B8FF57]">Instant</span>
                      </div>
                      <div className="rounded-2xl bg-white/[0.03] border border-white/[0.07] px-4 py-3 flex items-center gap-3 text-xs text-zinc-400">
                        <Smartphone className="w-4 h-4" />
                        <span>Pay with USSD</span>
                      </div>
                    </div>
                  ) : (
                    <div
                      className={`rounded-2xl bg-[#09090B] p-4 space-y-2.5 transition-all duration-300 ${
                        s3Detected
                          ? 'border-2 border-[#B8FF57] shadow-[0_0_32px_rgba(184,255,87,0.22)]'
                          : 'border border-white/[0.1]'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-zinc-400">Bank Name</span>
                        <span className="font-semibold text-white">Checkout Virtual Bank</span>
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-zinc-400">Account Number</span>
                        <span className="font-mono-code font-bold text-white tracking-wider">
                          0048 2910 34
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-zinc-400">Exact Amount</span>
                        <span className="font-display font-extrabold text-[#B8FF57]">₦24,500</span>
                      </div>

                      {s3Detected && (
                        <div className="pt-2 border-t border-white/[0.08] flex items-center justify-between text-[11px] font-bold text-[#B8FF57]">
                          <span className="inline-flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-[#B8FF57] animate-pulse" />
                            SPREE detected bank-transfer checkout
                          </span>
                          <span>No copy-paste</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <AnimatedCursor
                  xPct={26 + s3Move * 32}
                  yPct={28 + s3Move * 30}
                  clicking={s3Click}
                  visible={!s3ShowAccount}
                />
              </div>
            )}

            {/* SCENE 04: TAP PAY WITH SPREE */}
            {sceneIdx === 3 && (
              <div className="relative z-10 w-full max-w-lg flex flex-col items-center">
                {!s4DrawerOpen ? (
                  <div className="w-full rounded-3xl bg-[#131318] border border-white/[0.08] p-6 min-h-[240px] relative flex flex-col justify-between">
                    <div className="space-y-1">
                      <div className="text-xs text-zinc-500">Merchant Transfer Screen</div>
                      <div className="font-display text-2xl font-extrabold text-white">₦24,500</div>
                    </div>

                    {/* Floating Pay with SPREE Pill */}
                    <div
                      className="self-end inline-flex items-center gap-3 px-4 py-3 rounded-2xl bg-[#09090B] border-2 border-[#B8FF57] shadow-[0_14px_40px_rgba(184,255,87,0.28)]"
                      style={{
                        opacity: s4PillIn,
                        transform: `translateY(${(1 - s4PillIn) * 24}px)`,
                      }}
                    >
                      <FoldedNoteLogo size={24} />
                      <div className="text-left">
                        <div className="text-[9px] font-extrabold uppercase tracking-wider text-zinc-400">
                          Pay with <span className="text-[#B8FF57]">SPREE</span>
                        </div>
                        <div className="font-display text-base font-extrabold text-white leading-none">
                          <span className="text-[#B8FF57]">₦</span>24,500
                        </div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-[#B8FF57]" />
                    </div>
                  </div>
                ) : (
                  <div className="w-full max-w-sm rounded-3xl bg-[#121216] border-2 border-[#B8FF57]/50 p-5 shadow-[0_20px_60px_rgba(0,0,0,0.7)] space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <FoldedNoteLogo size={24} />
                        <span className="spree-wordmark spree-wordmark-split text-sm">SPREE</span>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full bg-[#B8FF57]/15 text-[#B8FF57] text-[10px] font-extrabold">
                        1-Tap Checkout
                      </span>
                    </div>

                    <div className="rounded-2xl bg-[#09090B] border border-white/[0.08] p-3.5 space-y-2 text-xs">
                      <div className="flex justify-between">
                        <span className="text-zinc-400">Merchant receives</span>
                        <span className="font-display font-extrabold text-white">₦24,500</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-zinc-400">SPREE fee (1%)</span>
                        <span className="text-zinc-200 font-semibold">+₦245</span>
                      </div>
                      <div className="pt-2 border-t border-white/[0.08] flex justify-between font-bold">
                        <span className="text-zinc-200">Total debited</span>
                        <span className="text-[#B8FF57]">₦24,745 (~17.24 USDC)</span>
                      </div>
                    </div>

                    <div
                      className={`w-full rounded-2xl py-3.5 text-center font-display text-sm font-extrabold transition-all ${
                        s4PayClick
                          ? 'bg-[#d6ff99] text-[#09090B] scale-[0.97]'
                          : 'bg-[#B8FF57] text-[#09090B]'
                      }`}
                    >
                      {s4PayClick ? 'Settling Naira transfer...' : 'Pay ₦24,500 Now'}
                    </div>
                  </div>
                )}

                <AnimatedCursor
                  xPct={s4DrawerOpen ? 46 + s4CursorMove * 10 : 54}
                  yPct={s4DrawerOpen ? 50 + s4CursorMove * 30 : 72}
                  clicking={s4PayClick}
                  visible={s4DrawerOpen && localT >= 0.44}
                />
              </div>
            )}

            {/* SCENE 05: PAID + RECEIPT DELIVERED */}
            {sceneIdx === 4 && (
              <div className="relative z-10 w-full max-w-md flex flex-col items-center gap-4">
                <div
                  className="w-full rounded-3xl bg-[#131318] border border-[#B8FF57]/45 p-6 text-center space-y-3 shadow-[0_0_50px_rgba(184,255,87,0.16)]"
                  style={{
                    transform: `scale(${0.92 + s5Burst * 0.08})`,
                    opacity: Math.max(0.2, s5Burst),
                  }}
                >
                  <div className="mx-auto w-14 h-14 rounded-full bg-[#B8FF57] text-[#09090B] flex items-center justify-center shadow-[0_0_30px_rgba(184,255,87,0.5)]">
                    <Check className="w-8 h-8 stroke-[3]" />
                  </div>
                  <div className="font-display text-2xl font-extrabold text-white">
                    Paid ₦24,500
                  </div>
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#B8FF57]/12 border border-[#B8FF57]/30 text-xs font-semibold text-[#B8FF57]">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Merchant order auto-confirmed
                  </div>
                </div>

                {/* Email Receipt Notification Pill */}
                <div
                  className="w-full rounded-2xl bg-[#0D0D12] border border-white/[0.1] px-4 py-3 flex items-center justify-between gap-3 transition-all"
                  style={{
                    opacity: s5EmailIn,
                    transform: `translateY(${(1 - s5EmailIn) * 16}px)`,
                  }}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-[#B8FF57]/12 border border-[#B8FF57]/30 flex items-center justify-center text-[#B8FF57] shrink-0">
                      <Mail className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">
                        Receipt sent to your email
                      </div>
                      <div className="text-[11px] text-zinc-400 truncate">
                        Payment, deposit, and refund receipts delivered automatically
                      </div>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono-code text-[#B8FF57] shrink-0">Just now</span>
                </div>
              </div>
            )}

            {/* Bottom Caption Bar inside Stage */}
            <div className="absolute bottom-3.5 inset-x-4 sm:bottom-5 sm:inset-x-6 z-20 flex justify-center">
              <div className="px-4 py-2 rounded-2xl bg-black/75 border border-white/[0.1] backdrop-blur-md text-xs sm:text-[13px] text-zinc-200 text-center max-w-xl">
                {currentScene.caption}
              </div>
            </div>
          </div>

          {/* VIDEO CONTROLS BAR */}
          <div className="px-4 sm:px-6 py-4 bg-[#0D0D11] border-t border-white/[0.08] space-y-3.5">
            {/* Scrubber Row */}
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                aria-label={playing ? 'Pause walkthrough' : 'Play walkthrough'}
                className="w-9 h-9 rounded-xl bg-[#B8FF57] text-[#09090B] hover:bg-[#c8ff7a] flex items-center justify-center shrink-0 transition cursor-pointer"
              >
                {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
              </button>

              <button
                type="button"
                onClick={() => {
                  setTimeSec(0);
                  setPlaying(true);
                }}
                aria-label="Restart walkthrough"
                className="w-9 h-9 rounded-xl bg-white/[0.05] border border-white/[0.09] text-zinc-300 hover:text-white flex items-center justify-center shrink-0 transition cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>

              {/* Clickable Progress Bar */}
              <div
                ref={scrubberRef}
                onClick={handleScrubClick}
                className="flex-1 h-7 flex items-center cursor-pointer group"
                role="slider"
                aria-label="Walkthrough timeline"
                aria-valuemin={0}
                aria-valuemax={TOTAL_DURATION}
                aria-valuenow={Math.round(timeSec)}
              >
                <div className="relative w-full h-2 rounded-full bg-white/[0.1] overflow-hidden">
                  <div
                    className="h-full bg-[#B8FF57] rounded-full"
                    style={{ width: `${(timeSec / TOTAL_DURATION) * 100}%` }}
                  />
                  {/* Scene tick marks */}
                  {[20, 40, 60, 80].map((pct) => (
                    <span
                      key={pct}
                      className="absolute top-0 bottom-0 w-0.5 bg-[#0D0D11]"
                      style={{ left: `${pct}%` }}
                    />
                  ))}
                </div>
              </div>

              <span className="font-mono-code text-[11px] text-zinc-400 tabular-nums shrink-0">
                {formatTimecode(timeSec)} / {formatTimecode(TOTAL_DURATION)}
              </span>
            </div>

            {/* 5 Clickable Scene Chapter Pills */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {SCENES.map((s) => {
                const active = s.id === sceneIdx;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => jumpToScene(s.id)}
                    className={`px-3 py-2 rounded-xl text-left border transition cursor-pointer ${
                      active
                        ? 'bg-[#B8FF57]/14 border-[#B8FF57]/50 text-white'
                        : 'bg-white/[0.03] border-white/[0.07] text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.06]'
                    }`}
                  >
                    <div
                      className={`font-mono-code text-[10px] font-bold ${
                        active ? 'text-[#B8FF57]' : 'text-zinc-500'
                      }`}
                    >
                      {s.num}
                    </div>
                    <div className="text-xs font-semibold truncate">{s.short}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Bottom Install CTA */}
        <div className="rounded-3xl bg-[#111115] border border-white/[0.09] p-6 sm:p-7 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="text-center sm:text-left space-y-1">
            <h2 className="font-display text-lg sm:text-xl font-extrabold text-white">
              Ready to try SPREE on real checkouts?
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400">
              Install the Chrome extension and create your account in under 30 seconds.
            </p>
          </div>
          <a
            href={CHROME_WEB_STORE_URL}
            target="_blank"
            rel="noreferrer"
            className="group w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-[#B8FF57] text-[#09090B] font-display text-sm font-extrabold hover:bg-[#c8ff7a] transition shrink-0"
          >
            <Chrome className="w-4 h-4 spree-icon-chrome" />
            Add SPREE to Chrome
            <ArrowRight className="w-4 h-4" />
          </a>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-white/[0.08] bg-[#070709]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <FoldedNoteLogo size={22} />
            <span className="spree-wordmark spree-wordmark-split text-sm">SPREE</span>
            <span className="text-xs text-zinc-500">spendingspree.xyz</span>
          </div>
          <div className="flex flex-wrap items-center justify-center sm:justify-end gap-x-5 gap-y-2 text-xs text-zinc-400">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="hover:text-white transition cursor-pointer"
            >
              Home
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
              Support
            </a>
            <a
              href="https://www.coingecko.com/en/api"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#B8FF57]/10 border border-[#B8FF57]/30 text-[11px] text-zinc-200 hover:bg-[#B8FF57]/20 transition"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[#B8FF57]" />
              <span>
                Data provided by <strong className="text-[#B8FF57]">CoinGecko</strong>
              </span>
              <ArrowUpRight className="w-3 h-3 text-[#B8FF57]" />
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
