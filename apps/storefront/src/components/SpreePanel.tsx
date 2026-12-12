import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  SpreeArrowDownLeftIcon as ArrowDownLeft,
  SpreeArrowRightIcon as ArrowRight,
  SpreeArrowUpRightIcon as ArrowUpRight,
  SpreeCheckIcon as Check,
  SpreeConfirmedIcon as CheckCircle2,
  SpreeChevronLeftIcon as ChevronLeft,
  SpreeClockIcon as Clock,
  SpreeCopyIcon as Copy,
  SpreeArrowUpRightIcon as ExternalLink,
  SpreeHelpIcon as HelpCircle,
  SpreeHistoryIcon as History,
  SpreeLogoutIcon as LogOut,
  SpreeRefreshIcon as RefreshCw,
  SpreeBagIcon as ShoppingBag,
} from './SpreeIcons';
import {
  AssetHealthSignal,
  BankAccountLookupResult,
  BankTransferRecord,
  calculateFundingFee,
  CheckoutQuoteResponse,
  FundingRecord,
  MIN_TRANSFER_NGN,
  PaymentChannel,
  ReceiptThenVsNow,
  SupportedAsset,
  TransferStatus,
  UserAccountSummary,
} from '@spree/shared';
import { client, getStoredWebAuth, HealthInfo, saveStoredWebAuth } from '../lib/client';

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

function SpreeMark({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="12 10 40 44" fill="none" aria-hidden="true">
      <path d="M16 26L38 14L48 26L26 38L16 26Z" fill="#B8FF57" />
      <path d="M16 38L38 26L48 38L26 50L16 38Z" fill="#FFFFFF" />
    </svg>
  );
}

function TokenEmblem({ asset }: { asset: SupportedAsset }) {
  if (asset === 'USDC') {
    return (
      <span className="w-6 h-6 rounded-full bg-[#2775CA]/20 border border-[#2775CA]/60 flex items-center justify-center shrink-0">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="9.5" stroke="#60A5FA" strokeWidth="1.8" />
          <path
            d="M12 6.5v11M14.7 9.4c0-1.1-1.2-1.9-2.7-1.9s-2.7.8-2.7 1.9c0 2.5 5.4 1.6 5.4 4.3 0 1.2-1.2 2-2.7 2s-2.7-.8-2.7-2"
            stroke="#FFFFFF"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
        </svg>
      </span>
    );
  }
  if (asset === 'USDT') {
    return (
      <span className="w-6 h-6 rounded-full bg-[#26A17B]/20 border border-[#26A17B]/60 flex items-center justify-center shrink-0">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M6.5 7.5h11M12 7.5v10"
            stroke="#FFFFFF"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          <ellipse cx="12" cy="12.2" rx="6.5" ry="2.2" stroke="#34D399" strokeWidth="1.6" />
        </svg>
      </span>
    );
  }
  return (
    <span className="w-6 h-6 rounded-full bg-[#B8FF57]/15 border border-[#B8FF57]/55 flex items-center justify-center shrink-0">
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M5.5 8.5L7.8 6.2H18.5L16.2 8.5H5.5Z" fill="#B8FF57" />
        <path d="M5.5 13.2L7.8 10.9H18.5L16.2 13.2H5.5Z" fill="#FFFFFF" />
        <path d="M5.5 17.8L7.8 15.5H18.5L16.2 17.8H5.5Z" fill="#34D399" />
      </svg>
    </span>
  );
}

function LiveRateBoard({ signals }: { signals: AssetHealthSignal[] }) {
  return (
    <div className="rounded-2xl bg-[#0B0B0E] border border-white/[0.1] overflow-hidden">
      <div className="px-3 py-1.5 bg-white/[0.03] border-b border-white/[0.07] flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 text-[9.5px] font-bold uppercase tracking-[0.12em] text-zinc-400">
          <span className="w-1.5 h-1.5 rounded-full bg-[#B8FF57] animate-pulse" />
          Live Rates
        </span>
        <span className="text-[9.5px] font-bold uppercase tracking-[0.1em] text-[#B8FF57]">
          Solana
        </span>
      </div>
      <div className="grid grid-cols-3 divide-x divide-white/[0.07]">
        {(['USDC', 'USDT', 'SOL'] as SupportedAsset[]).map((asset) => {
          const sig = signals.find((s) => s.asset === asset);
          const formatted = sig
            ? sig.priceNgn >= 10_000
              ? Math.round(sig.priceNgn).toLocaleString()
              : sig.priceNgn.toLocaleString(undefined, { maximumFractionDigits: 2 })
            : '--';
          return (
            <div
              key={asset}
              className="px-2 py-2.5 flex flex-col items-center gap-1.5 hover:bg-white/[0.03] transition"
            >
              <div className="flex items-center gap-1.5">
                <TokenEmblem asset={asset} />
                <span className="font-brand text-[11px] font-extrabold tracking-tight text-white">
                  {asset}
                </span>
              </div>
              <div className="font-display text-[12.5px] font-bold tabular-nums tracking-tight text-white leading-none">
                <span className="text-[#B8FF57] mr-0.5">₦</span>
                {formatted}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function SolanaQrCard({ address }: { address: string }) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    void QRCode.toDataURL(address, {
      width: 176,
      margin: 1,
      errorCorrectionLevel: 'H',
      color: { dark: '#09090B', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, [address]);

  return (
    <div className="flex justify-center">
      <div className="relative p-2.5 rounded-2xl bg-white border-2 border-[#B8FF57]/80 shadow-[0_8px_24px_rgba(184,255,87,0.12)]">
        {qrDataUrl ? (
          <img
            src={qrDataUrl}
            alt="Solana deposit QR code"
            className="w-[152px] h-[152px] block rounded-lg"
          />
        ) : (
          <div className="w-[152px] h-[152px] rounded-lg bg-zinc-100 animate-pulse" />
        )}
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="w-8 h-8 rounded-lg bg-[#09090B] border-2 border-white flex items-center justify-center shadow-md">
            <svg width="20" height="20" viewBox="12 10 40 44" fill="none" aria-hidden="true">
              <path d="M16 26L38 14L48 26L26 38L16 26Z" fill="#B8FF57" />
              <path d="M16 38L38 26L48 38L26 50L16 38Z" fill="#FFFFFF" />
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
}

function SpreeWordmark({
  dark = false,
  size = 'md',
}: {
  dark?: boolean;
  size?: 'sm' | 'md' | 'lg';
}) {
  const sizeClass =
    size === 'sm' ? 'text-[11px]' : size === 'lg' ? 'text-[18px]' : 'text-[15px]';
  return (
    <span
      className={`spree-wordmark ${sizeClass} ${
        dark ? 'text-[#09090B]' : 'spree-wordmark-split'
      }`}
    >
      SPREE
    </span>
  );
}

function SpreeSignupIllustration() {
  return (
    <div className="relative rounded-[24px] bg-[#B8FF57] border-2 border-[#09090B] overflow-hidden shadow-[0_6px_0_#1c260e]">
      <div className="px-4 pt-3.5 pb-1 flex items-center justify-between relative z-10">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-full bg-[#09090B] flex items-center justify-center">
            <svg width="20" height="20" viewBox="12 10 40 44" fill="none" aria-hidden="true">
              <path d="M16 26L38 14L48 26L26 38L16 26Z" fill="#B8FF57" />
              <path d="M16 38L38 26L48 38L26 50L16 38Z" fill="#FFFFFF" />
            </svg>
          </div>
          <SpreeWordmark dark size="md" />
        </div>
        <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border-[1.5px] border-[#09090B] text-[#09090B]">
          1-Tap Pay
        </span>
      </div>

      <svg
        viewBox="0 0 360 198"
        className="w-full h-[186px] block select-none"
        fill="none"
        aria-hidden="true"
      >
        <circle cx="52" cy="48" r="54" fill="#A6F53C" />
        <circle cx="318" cy="128" r="64" fill="#A6F53C" />
        <path d="M126 198C136 144 218 134 252 198H126Z" fill="#9CEB31" />

        <g transform="translate(26 24) rotate(-14)">
          <path
            d="M22 4C11.5 4 3 12.2 3 22.4C3 35.4 22 50 22 50C22 50 41 35.4 41 22.4C41 12.2 32.5 4 22 4Z"
            fill="#09090B"
          />
          <circle cx="22" cy="21" r="7.5" fill="#B8FF57" />
        </g>

        <g transform="translate(268 12) rotate(14)">
          <rect x="0" y="0" width="54" height="40" rx="11" fill="#09090B" />
          <rect x="9" y="11" width="16" height="8" rx="3" fill="#B8FF57" />
          <circle cx="40" cy="27" r="4" fill="#FFFFFF" />
        </g>

        <path
          d="M66 98L70 86L74 98L86 102L74 106L70 118L66 106L54 102L66 98Z"
          fill="#FFFFFF"
          stroke="#09090B"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />

        <path
          d="M302 68L308 82L323 84L312 94L315 109L302 101L289 109L292 94L281 84L296 82L302 68Z"
          fill="#FFFFFF"
          stroke="#09090B"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />

        <circle cx="114" cy="40" r="4" fill="#09090B" />
        <circle cx="332" cy="128" r="4.5" fill="#09090B" />
        <rect
          x="24"
          y="130"
          width="10"
          height="4"
          rx="2"
          transform="rotate(-28 24 130)"
          fill="#FFFFFF"
        />

        <g className="spree-float">
          <path
            d="M126 138L142 66L160 69L149 138"
            fill="#FFFFFF"
            stroke="#09090B"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <path
            d="M234 138L218 66L200 69L211 138"
            fill="#FFFFFF"
            stroke="#09090B"
            strokeWidth="3"
            strokeLinejoin="round"
          />

          <rect
            x="144"
            y="24"
            width="72"
            height="58"
            rx="14"
            fill="#FFFFFF"
            stroke="#09090B"
            strokeWidth="3"
          />
          <path
            d="M145.5 64C157 52 167 54 176 62C186 52 201 49 214.5 64V68C214.5 74.8 209 80.5 202 80.5H158C151 80.5 145.5 74.8 145.5 68V64Z"
            fill="#09090B"
          />
          <circle cx="166" cy="43" r="8" fill="#B8FF57" stroke="#09090B" strokeWidth="2.5" />
          <path
            d="M188 41H203M188 48H198"
            stroke="#09090B"
            strokeWidth="2.8"
            strokeLinecap="round"
          />

          <path
            d="M159 116C157 98 167 90 180 90C193 90 202 99 199 114C204 117 205 126 198 131H158C152 126 153 118 159 116Z"
            fill="#09090B"
          />
          <circle cx="182" cy="115" r="16.5" fill="#FFFFFF" stroke="#09090B" strokeWidth="3" />
          <path
            d="M166 112C171 101 186 98 196 107C189 107 180 105 174 111C170 115 166 115 166 112Z"
            fill="#09090B"
          />
          <circle cx="177" cy="113" r="1.8" fill="#09090B" />
          <circle cx="188" cy="113" r="1.8" fill="#09090B" />
          <path
            d="M178 120C180.5 123 185 123 187.5 120"
            stroke="#09090B"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </g>

        <g>
          <rect
            x="48"
            y="134"
            width="264"
            height="48"
            rx="16"
            fill="#FFFFFF"
            stroke="#09090B"
            strokeWidth="2.8"
          />
          <text
            x="64"
            y="165"
            fill="#09090B"
            fontFamily="Bricolage Grotesque, Outfit, sans-serif"
            fontWeight="800"
            fontSize="19.5"
            letterSpacing="-0.6"
          >
            Spend crypto like cash
          </text>
          <rect
            x="286"
            y="146"
            width="3.5"
            height="24"
            rx="1.75"
            fill="#7AD610"
            className="spree-cursor-blink"
          />
        </g>
      </svg>
    </div>
  );
}

function formatStatus(status: TransferStatus): { label: string; style: string } {
  switch (status) {
    case 'TRANSFER_SUCCESS':
      return {
        label: 'Paid',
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

function OnboardingSlides({ onFinish }: { onFinish: () => void }) {
  const [step, setStep] = useState(0);

  const slides = [
    {
      badge: 'Step 01',
      title: 'Create your SPREE account',
      desc: 'Sign up with your name and 6-digit email code to get your permanent Solana address.',
      visual: (
        <svg viewBox="0 0 320 176" className="w-full h-[168px] block select-none" fill="none" aria-hidden="true">
          <circle cx="42" cy="36" r="46" fill="#A6F53C" />
          <circle cx="284" cy="144" r="52" fill="#A6F53C" />
          <rect x="34" y="18" width="252" height="140" rx="18" fill="#FFFFFF" stroke="#09090B" strokeWidth="2.8" />
          <g transform="translate(50 31) scale(0.45)">
            <path d="M16 26L38 14L48 26L26 38L16 26Z" fill="#09090B" />
            <path d="M16 38L38 26L48 38L26 50L16 38Z" fill="#7AD610" />
          </g>
          <text x="76" y="46" fill="#09090B" fontFamily="Unbounded,sans-serif" fontWeight="900" fontSize="11.5">SPREE</text>
          <rect x="50" y="59" width="220" height="24" rx="8" fill="#F4F4F5" stroke="#D4D4D8" strokeWidth="1.5" />
          <text x="61" y="74.5" fill="#52525B" fontFamily="IBM Plex Mono,monospace" fontWeight="600" fontSize="10.5">ada@email.com</text>
          {[0, 1, 2, 3, 4, 5].map((n) => (
            <g key={n} transform={`translate(${50 + n * 37.5} 93)`}>
              <rect width="32" height="32" rx="8" fill="#09090B" />
              <text x="16" y="20.5" textAnchor="middle" fill="#B8FF57" fontFamily="IBM Plex Mono,monospace" fontWeight="700" fontSize="12.5">
                {['4', '8', '2', '9', '1', '6'][n]}
              </text>
            </g>
          ))}
          <text x="160" y="144" textAnchor="middle" fill="#71717A" fontFamily="DM Sans,sans-serif" fontWeight="700" fontSize="9">
            PASSWORDLESS 6-DIGIT EMAIL SIGN-IN
          </text>
        </svg>
      ),
    },
    {
      badge: 'Step 02 · Solana Network',
      title: 'Fund SOL, USDC, or USDT',
      desc: 'Send SOL, USDC, or USDT on the Solana network to your SPREE address to top up in seconds.',
      visual: (
        <svg viewBox="0 0 320 176" className="w-full h-[168px] block select-none" fill="none" aria-hidden="true">
          <circle cx="280" cy="36" r="46" fill="#A6F53C" />
          <circle cx="40" cy="146" r="48" fill="#A6F53C" />
          <rect x="30" y="18" width="260" height="140" rx="18" fill="#FFFFFF" stroke="#09090B" strokeWidth="2.8" />
          <rect x="46" y="36" width="76" height="76" rx="11" fill="#09090B" />
          <rect x="55" y="45" width="20" height="20" rx="3" fill="#B8FF57" />
          <rect x="60" y="50" width="10" height="10" rx="1.5" fill="#09090B" />
          <rect x="93" y="45" width="20" height="20" rx="3" fill="#FFFFFF" />
          <rect x="98" y="50" width="10" height="10" rx="1.5" fill="#09090B" />
          <rect x="55" y="83" width="20" height="20" rx="3" fill="#FFFFFF" />
          <rect x="60" y="88" width="10" height="10" rx="1.5" fill="#09090B" />
          <rect x="81" y="70" width="15" height="15" rx="3" fill="#B8FF57" />
          <rect x="99" y="90" width="13" height="13" rx="2" fill="#B8FF57" />
          <text x="136" y="49" fill="#71717A" fontFamily="DM Sans,sans-serif" fontWeight="800" fontSize="9">SOLANA NETWORK ONLY</text>
          <g transform="translate(136 58)">
            <rect width="42" height="22" rx="11" fill="#09090B" />
            <text x="21" y="14.5" textAnchor="middle" fill="#B8FF57" fontFamily="Unbounded,sans-serif" fontWeight="800" fontSize="8.5">SOL</text>
          </g>
          <g transform="translate(182 58)">
            <rect width="44" height="22" rx="11" fill="#09090B" />
            <text x="22" y="14.5" textAnchor="middle" fill="#FFFFFF" fontFamily="Unbounded,sans-serif" fontWeight="800" fontSize="8">USDC</text>
          </g>
          <g transform="translate(230 58)">
            <rect width="44" height="22" rx="11" fill="#09090B" />
            <text x="22" y="14.5" textAnchor="middle" fill="#FFFFFF" fontFamily="Unbounded,sans-serif" fontWeight="800" fontSize="8">USDT</text>
          </g>
          <g className="spree-float">
            <rect x="136" y="90" width="138" height="30" rx="10" fill="#B8FF57" stroke="#09090B" strokeWidth="2.2" />
            <text x="205" y="109" textAnchor="middle" fill="#09090B" fontFamily="Bricolage Grotesque,sans-serif" fontWeight="800" fontSize="12">+₦182,400 Credited</text>
          </g>
          <text x="160" y="143" textAnchor="middle" fill="#52525B" fontFamily="IBM Plex Mono,monospace" fontWeight="600" fontSize="9.5">
            Instant deposit detection · 1% fee
          </text>
        </svg>
      ),
    },
    {
      badge: 'Step 03',
      title: 'Go to Payment',
      desc: 'Shop on Jumia, Jiji, Konga, Chowdeck, or any store where you pay with Naira.',
      visual: (
        <svg viewBox="0 0 320 176" className="w-full h-[168px] block select-none" fill="none" aria-hidden="true">
          <circle cx="42" cy="36" r="46" fill="#A6F53C" />
          <circle cx="288" cy="144" r="52" fill="#A6F53C" />
          <rect x="44" y="20" width="232" height="136" rx="18" fill="#FFFFFF" stroke="#09090B" strokeWidth="2.8" />
          <circle cx="64" cy="37" r="4" fill="#09090B" />
          <circle cx="77" cy="37" r="4" fill="#09090B" opacity="0.28" />
          <circle cx="90" cy="37" r="4" fill="#09090B" opacity="0.28" />
          <line x1="45" y1="50" x2="275" y2="50" stroke="#09090B" strokeWidth="2" />
          <rect x="62" y="64" width="38" height="34" rx="9" fill="#09090B" />
          <path d="M74 78h14l-1.5 11h-11L74 78z" fill="#B8FF57" />
          <path d="M77 78v-3a4 4 0 0 1 8 0v3" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
          <rect x="110" y="69" width="84" height="9" rx="4.5" fill="#09090B" />
          <rect x="110" y="84" width="54" height="7" rx="3.5" fill="#A1A1AA" />
          <text x="256" y="82" textAnchor="end" fill="#09090B" fontFamily="Bricolage Grotesque,sans-serif" fontWeight="800" fontSize="14">₦48,500</text>
          <rect x="62" y="110" width="196" height="32" rx="10" fill="#09090B" />
          <text x="160" y="130" textAnchor="middle" fill="#B8FF57" fontFamily="Bricolage Grotesque,sans-serif" fontWeight="800" fontSize="12.5">Proceed to Payment →</text>
          <g className="spree-float" transform="translate(226 124)">
            <path d="M2 2L22 10L13 13L10 22L2 2Z" fill="#FFFFFF" stroke="#09090B" strokeWidth="2.5" strokeLinejoin="round" />
          </g>
        </svg>
      ),
    },
    {
      badge: 'Step 04 · Important',
      title: 'Pick Bank Transfer',
      desc: 'Select "Pay with Bank Transfer" at checkout to wake SPREE up.',
      visual: (
        <svg viewBox="0 0 320 176" className="w-full h-[168px] block select-none" fill="none" aria-hidden="true">
          <circle cx="282" cy="36" r="46" fill="#A6F53C" />
          <circle cx="38" cy="146" r="48" fill="#A6F53C" />
          <rect x="44" y="16" width="232" height="144" rx="18" fill="#FFFFFF" stroke="#09090B" strokeWidth="2.8" />
          <text x="64" y="39" fill="#09090B" fontFamily="Bricolage Grotesque,sans-serif" fontWeight="800" fontSize="12">SELECT PAYMENT METHOD</text>
          <rect x="60" y="50" width="200" height="27" rx="9" fill="#F4F4F5" stroke="#E4E4E7" strokeWidth="1.5" />
          <rect x="72" y="59" width="14" height="9" rx="2" fill="#A1A1AA" />
          <text x="94" y="67.5" fill="#71717A" fontFamily="DM Sans,sans-serif" fontWeight="600" fontSize="11.5">Pay with Card</text>
          <rect x="56" y="83" width="208" height="36" rx="11" fill="#09090B" stroke="#09090B" strokeWidth="2.4" />
          <circle cx="75" cy="101" r="9" fill="#B8FF57" />
          <path d="M71 101l3 3 5.5-5.5" stroke="#09090B" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          <text x="93" y="105" fill="#FFFFFF" fontFamily="Bricolage Grotesque,sans-serif" fontWeight="800" fontSize="12.5">Pay with Bank Transfer</text>
          <rect x="60" y="125" width="200" height="24" rx="8" fill="#F4F4F5" stroke="#E4E4E7" strokeWidth="1.5" />
          <text x="74" y="140.5" fill="#71717A" fontFamily="DM Sans,sans-serif" fontWeight="600" fontSize="11">Pay with USSD</text>
          <g className="spree-float" transform="translate(238 98)">
            <path d="M2 2L22 10L13 13L10 22L2 2Z" fill="#B8FF57" stroke="#09090B" strokeWidth="2.4" strokeLinejoin="round" />
          </g>
        </svg>
      ),
    },
    {
      badge: 'Step 05',
      title: 'Tap Pay with SPREE',
      desc: 'SPREE pops up automatically. Tap once to pay with crypto & confirm.',
      visual: (
        <svg viewBox="0 0 320 176" className="w-full h-[168px] block select-none" fill="none" aria-hidden="true">
          <circle cx="48" cy="40" r="46" fill="#A6F53C" />
          <circle cx="282" cy="134" r="54" fill="#A6F53C" />
          <rect x="28" y="18" width="208" height="106" rx="16" fill="#FFFFFF" stroke="#09090B" strokeWidth="2.6" />
          <text x="44" y="40" fill="#71717A" fontFamily="DM Sans,sans-serif" fontWeight="700" fontSize="9.5">TRANSFER EXACT AMOUNT</text>
          <text x="44" y="61" fill="#09090B" fontFamily="Bricolage Grotesque,sans-serif" fontWeight="800" fontSize="19">₦48,500</text>
          <rect x="44" y="72" width="128" height="20" rx="6" fill="#F4F4F5" />
          <text x="52" y="85.5" fill="#09090B" fontFamily="IBM Plex Mono,monospace" fontWeight="600" fontSize="10.5">0000000201 · Titan</text>
          <rect x="44" y="99" width="94" height="14" rx="5" fill="#E4E4E7" />
          <g className="spree-float">
            <g transform="translate(184 42) rotate(-18)">
              <rect width="34" height="18" rx="4" fill="#FFFFFF" stroke="#09090B" strokeWidth="2" />
              <text x="17" y="12.5" textAnchor="middle" fill="#09090B" fontWeight="800" fontSize="9">₦</text>
            </g>
            <g transform="translate(226 24) rotate(12)">
              <rect width="34" height="18" rx="4" fill="#09090B" stroke="#FFFFFF" strokeWidth="1.6" />
              <text x="17" y="12.5" textAnchor="middle" fill="#B8FF57" fontWeight="800" fontSize="9">₦</text>
            </g>
            <g transform="translate(260 52) rotate(26)">
              <rect width="32" height="17" rx="4" fill="#FFFFFF" stroke="#09090B" strokeWidth="2" />
              <text x="16" y="12" textAnchor="middle" fill="#09090B" fontWeight="800" fontSize="9">₦</text>
            </g>
          </g>
          <g transform="translate(92 104)">
            <rect x="0" y="4" width="206" height="52" rx="26" fill="#09090B" />
            <rect x="0" y="0" width="206" height="52" rx="26" fill="#09090B" stroke="#FFFFFF" strokeWidth="2.5" />
            <g transform="translate(16 11) scale(0.47)">
              <path d="M16 26L38 14L48 26L26 38L16 26Z" fill="#B8FF57" />
              <path d="M16 38L38 26L48 38L26 50L16 38Z" fill="#FFFFFF" />
            </g>
            <text x="52" y="21" fill="#A1A1AA" fontFamily="Unbounded,sans-serif" fontWeight="800" fontSize="7.5">PAY WITH SPREE</text>
            <text x="52" y="39" fill="#B8FF57" fontFamily="Bricolage Grotesque,sans-serif" fontWeight="800" fontSize="15">₦</text>
            <text x="64" y="39" fill="#FFFFFF" fontFamily="Bricolage Grotesque,sans-serif" fontWeight="800" fontSize="16">48,500</text>
            <circle cx="180" cy="26" r="14" fill="#B8FF57" />
            <path d="M175 26h10m-4-4 4 4-4 4" stroke="#09090B" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        </svg>
      ),
    },
  ];

  const current = slides[step];
  const isLast = step === slides.length - 1;

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <SpreeMark size={30} />
          <SpreeWordmark size="md" />
        </div>
        <button
          type="button"
          onClick={onFinish}
          className="text-[11px] font-semibold text-zinc-400 hover:text-white px-2.5 py-1 rounded-full bg-white/[0.04] border border-white/[0.08] cursor-pointer transition"
        >
          Skip
        </button>
      </div>

      <div className="relative rounded-[24px] bg-[#B8FF57] border-2 border-[#09090B] overflow-hidden shadow-[0_6px_0_#1c260e]">
        <div className="px-4 pt-3 flex items-center justify-between">
          <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#09090B] text-[#B8FF57]">
            {current.badge}
          </span>
          <span className="font-mono-code text-[10px] font-bold text-[#09090B]">
            0{step + 1} / 0{slides.length}
          </span>
        </div>
        {current.visual}
      </div>

      <div className="px-0.5 space-y-1">
        <h2 className="font-display text-[20px] font-extrabold tracking-tight leading-tight text-white">
          {current.title}
        </h2>
        <p className="text-xs text-zinc-400 leading-relaxed">{current.desc}</p>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-center gap-1.5">
          {slides.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setStep(idx)}
              aria-label={`Slide ${idx + 1}`}
              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                idx === step ? 'w-7 bg-[#B8FF57]' : 'w-2 bg-white/20 hover:bg-white/35'
              }`}
            />
          ))}
        </div>

        <div className="flex items-center gap-2">
          {step > 0 && (
            <button
              type="button"
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              className="px-3.5 py-3 rounded-2xl bg-white/[0.06] border border-white/[0.1] text-zinc-200 hover:bg-white/[0.12] transition cursor-pointer inline-flex items-center justify-center"
              aria-label="Previous slide"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => (isLast ? onFinish() : setStep((s) => s + 1))}
            className="flex-1 rounded-2xl bg-[#B8FF57] text-[#09090B] border-2 border-[#09090B] py-3 text-sm font-display font-bold tracking-tight hover:bg-[#c8ff7a] active:scale-[0.99] transition cursor-pointer inline-flex items-center justify-center gap-1.5"
          >
            {isLast ? 'Got it, let’s shop' : 'Next'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

function formatActivityTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  const timeStr = date.toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });
  if (sameDay) return `Today, ${timeStr}`;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    date.getFullYear() === yesterday.getFullYear() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getDate() === yesterday.getDate();
  if (isYesterday) return `Yesterday, ${timeStr}`;
  const dateStr = date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
  return `${dateStr}, ${timeStr}`;
}

export function SpreePanel({ target, onTransferOutcome }: SpreePanelProps) {
  const [tab, setTab] = useState<'checkout' | 'add' | 'activity'>('checkout');

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [otpStep, setOtpStep] = useState<'email' | 'code'>('email');
  const [otpIsExistingUser, setOtpIsExistingUser] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [account, setAccount] = useState<UserAccountSummary | null>(null);
  const [fundings, setFundings] = useState<FundingRecord[]>([]);
  const [transfers, setTransfers] = useState<BankTransferRecord[]>([]);

  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [quote, setQuote] = useState<CheckoutQuoteResponse | null>(null);
  const [guard, setGuard] = useState<{
    signals: AssetHealthSignal[];
    ngnPerUsdRate: number;
  } | null>(null);
  const [detectedLookup, setDetectedLookup] = useState<BankAccountLookupResult | null>(null);

  const [fundUsdAmount, setFundUsdAmount] = useState('50');
  const [copiedAddr, setCopiedAddr] = useState(false);

  const [pendingTransfer, setPendingTransfer] = useState<BankTransferRecord | null>(null);
  const [thenVsNow, setThenVsNow] = useState<ReceiptThenVsNow | null>(null);

  const [busy, setBusy] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState<boolean>(() => {
    try {
      return localStorage.getItem('spree_web_onboarding_done') !== '1';
    } catch {
      return false;
    }
  });
  const [balanceUnit, setBalanceUnit] = useState<'NGN' | 'USDC'>(() => {
    try {
      return localStorage.getItem('spree_balance_unit') === 'USDC' ? 'USDC' : 'NGN';
    } catch {
      return 'NGN';
    }
  });
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const [h, g] = await Promise.all([client.getHealth(), client.getHealthGuard()]);
        setHealth(h);
        setGuard(g);
        const saved = getStoredWebAuth();
        if (saved.userId && (saved.authToken || saved.authSession)) {
          await refreshAccount(saved.userId);
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to reach Spree');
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
      if (freshQuote) setQuote(freshQuote);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Refresh failed';
      if (/please sign in|forbidden|not found/i.test(msg)) {
        saveStoredWebAuth({ userId: '', authToken: '', authSession: '' });
        setAccount(null);
        return;
      }
      setErrorMsg(msg);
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
        })
        .catch(() => null);
    }, 8_000);
    return () => clearInterval(interval);
  }, [account?.userId]);

  async function handleSendOtp(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await client.sendOtp(email);
      const isExisting = Boolean(res.isExistingUser);
      setOtpIsExistingUser(isExisting);
      if (isExisting) setFullName('');
      setOtpStep('code');
      setOtpCode('');
      setStatusMsg(`Code sent to ${email.trim().toLowerCase()}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not send code');
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    if (!otpIsExistingUser && !fullName.trim()) {
      setErrorMsg('Enter your full name to create your account');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await client.verifyOtp({
        email,
        otp: otpCode,
        fullName: otpIsExistingUser ? undefined : fullName.trim() || undefined,
      });
      saveStoredWebAuth({
        userId: res.account.userId,
        authToken: res.token,
        authSession: res.sessionCookie,
      });
      setAccount(res.account);
      setOtpStep('email');
      setOtpCode('');
      await refreshAccount(res.account.userId);
      setTab(res.account.availableBalanceUsd > 0 ? 'checkout' : 'add');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid verification code');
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
      setStatusMsg(`Added ₦${Math.round(res.funding.netFundingUsd * ngnPerUsd).toLocaleString()}`);
      await refreshAccount(account.userId);
      setTab('checkout');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Top-up failed');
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
        setStatusMsg(`Paid ₦${res.transfer.ngnAmount.toLocaleString()}`);
      } else if (res.transfer.status === 'TRANSFER_PENDING') {
        setPendingTransfer(res.transfer);
        setStatusMsg(`Sending ₦${res.transfer.ngnAmount.toLocaleString()}...`);
      } else {
        setErrorMsg(res.transfer.failureReason || res.message);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Payment failed');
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
        message: eventType === 'payout_success' ? 'Paid!' : 'Refunded.',
      });
      setStatusMsg(eventType === 'payout_success' ? 'Paid!' : 'Refunded.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setBusy(false);
    }
  }

  function completeOnboarding() {
    setShowOnboarding(false);
    try {
      localStorage.setItem('spree_web_onboarding_done', '1');
    } catch {
      // ignore storage errors
    }
  }

  function copyAddress() {
    if (!account) return;
    void navigator.clipboard.writeText(account.depositWalletAddress);
    setCopiedAddr(true);
    setTimeout(() => setCopiedAddr(false), 1600);
  }

  const ngnPerUsd = quote?.ngnPerUsdRate ?? guard?.ngnPerUsdRate ?? 1360;
  const availableNgn = Math.round((account?.availableBalanceUsd ?? 0) * ngnPerUsd);
  const feePreview = calculateFundingFee(
    Number(fundUsdAmount) || 0,
    health?.platformFeeBps ?? 100,
    health?.platformMinFeeUsd ?? 0.1
  );

  const targetBelowMin = target.ngnAmount < MIN_TRANSFER_NGN;
  const targetFeeNgn = Math.round(quote?.feeNgn ?? Math.max(1, target.ngnAmount * 0.01));
  const targetTotalNgn = Math.round(quote?.totalNgnWithFee ?? target.ngnAmount + targetFeeNgn);
  const hasEnoughForTarget =
    account !== null && quote !== null && account.availableBalanceUsd >= quote.totalUsdWithFee;

  return (
    <aside className="bg-[#09090B] text-white rounded-[28px] border border-white/[0.1] shadow-2xl shadow-black/25 overflow-hidden flex flex-col p-5 gap-4">
      {!account ? (
        /* BRANDED SIGN-UP */
        <>
          <SpreeSignupIllustration />

          <div className="px-0.5 space-y-0.5">
            <h1 className="font-display text-[17px] font-bold tracking-tight leading-snug text-white">
              Shop your favorite Nigerian platforms with crypto.
            </h1>
            <p className="text-[11px] text-zinc-400">Any online checkout · Instant Crypto payment</p>
          </div>

          {errorMsg && (
            <div className="rounded-xl bg-red-500/12 border border-red-500/25 px-3 py-2 text-xs text-red-200">
              {errorMsg}
            </div>
          )}
          {statusMsg && (
            <div className="rounded-xl bg-[#B8FF57]/12 border border-[#B8FF57]/25 px-3 py-2 text-xs text-[#E4FFA8]">
              {statusMsg}
            </div>
          )}

          {otpStep === 'email' ? (
            <form onSubmit={handleSendOtp} className="space-y-2.5">
              <input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                type="email"
                required
                placeholder="Email address"
                className="w-full rounded-2xl bg-[#141418] border border-white/[0.1] px-4 py-3 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#B8FF57]"
              />
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-2xl bg-[#B8FF57] text-[#09090B] border-2 border-[#09090B] py-3.5 text-sm font-display font-bold tracking-tight hover:bg-[#c8ff7a] transition cursor-pointer disabled:opacity-50"
              >
                {busy ? 'Sending code...' : 'Continue with Email'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-2.5">
              {!otpIsExistingUser && (
                <input
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                  placeholder="Full name"
                  className="w-full rounded-2xl bg-[#141418] border border-white/[0.1] px-4 py-3 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#B8FF57]"
                />
              )}
              <input
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                inputMode="numeric"
                placeholder="6-digit code"
                maxLength={6}
                required
                autoFocus={otpIsExistingUser}
                className="w-full rounded-2xl bg-[#141418] border border-[#B8FF57]/50 px-4 py-3 text-center font-mono-code text-base tracking-[0.35em] text-white placeholder:text-zinc-500 placeholder:tracking-normal focus:outline-none focus:border-[#B8FF57]"
              />
              <button
                type="submit"
                disabled={busy || otpCode.length < 6 || (!otpIsExistingUser && !fullName.trim())}
                className="w-full rounded-2xl bg-[#B8FF57] text-[#09090B] border-2 border-[#09090B] py-3.5 text-sm font-display font-bold tracking-tight hover:bg-[#c8ff7a] transition cursor-pointer disabled:opacity-50"
              >
                {busy ? 'Verifying...' : 'Verify & Enter'}
              </button>
              <div className="flex items-center justify-between px-1 text-[11px] text-zinc-400">
                <button
                  type="button"
                  onClick={() => {
                    setOtpStep('email');
                    setOtpIsExistingUser(false);
                    setErrorMsg(null);
                    setStatusMsg(null);
                  }}
                  className="hover:text-white cursor-pointer"
                >
                  ← Change email
                </button>
                <button
                  type="button"
                  onClick={() => void client.sendOtp(email).then(() => setStatusMsg('New code sent'))}
                  className="text-[#B8FF57] hover:underline cursor-pointer"
                >
                  Resend code
                </button>
              </div>
            </form>
          )}
        </>
      ) : showOnboarding ? (
        <OnboardingSlides onFinish={completeOnboarding} />
      ) : (
        /* SIMPLIFIED INTERNAL VIEW */
        <>
          <header className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <SpreeMark size={34} />
              <SpreeWordmark size="lg" />
            </div>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setShowOnboarding(true)}
                className="p-2 rounded-xl bg-white/[0.04] border border-white/[0.08] hover:border-[#B8FF57]/40 hover:text-[#B8FF57] transition cursor-pointer"
                title="How SPREE works"
              >
                <HelpCircle className="w-3.5 h-3.5 text-zinc-300" />
              </button>
              <button
                onClick={() => void refreshAccount()}
                className="p-2 rounded-xl bg-white/[0.04] border border-white/[0.08] hover:bg-white/[0.09] transition cursor-pointer"
                title="Refresh"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-zinc-300 ${busy ? 'animate-spin' : ''}`} />
              </button>
              <button
                onClick={() => {
                  saveStoredWebAuth({ userId: '', authToken: '', authSession: '' });
                  setAccount(null);
                  setFundings([]);
                  setTransfers([]);
                  setOtpStep('email');
                  setOtpCode('');
                  setStatusMsg(null);
                  setErrorMsg(null);
                }}
                className="p-2 rounded-xl bg-white/[0.04] border border-white/[0.08] hover:bg-red-500/15 hover:border-red-500/30 transition cursor-pointer"
                title="Sign out"
              >
                <LogOut className="w-3.5 h-3.5 text-zinc-400" />
              </button>
            </div>
          </header>

          {errorMsg && (
            <div className="rounded-xl bg-red-500/12 border border-red-500/25 px-3 py-2 text-xs text-red-200">
              {errorMsg}
            </div>
          )}
          {statusMsg && (
            <div className="rounded-xl bg-[#B8FF57]/12 border border-[#B8FF57]/25 px-3 py-2 text-xs text-[#E4FFA8]">
              {statusMsg}
            </div>
          )}

          {/* Balance Bar with NGN / USDC Switcher */}
          <div className="spree-hero-glow rounded-3xl border border-white/[0.09] p-4">
            <div className="flex items-center justify-between text-[11px] text-zinc-400">
              <span className="truncate max-w-[180px]">{account.fullName}</span>
              <span className="font-mono-code text-[10px]">
                ₦{ngnPerUsd.toLocaleString()}/$1
              </span>
            </div>

            <div className="mt-2 flex items-center justify-between gap-2">
              <div className="font-display text-[32px] font-bold tracking-tight tabular-nums leading-none">
                {balanceUnit === 'NGN' ? (
                  <>
                    <span className="text-[#B8FF57] mr-0.5">₦</span>
                    {availableNgn.toLocaleString()}
                  </>
                ) : (
                  <>
                    {account.availableBalanceUsd.toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                    <span className="text-[14px] font-brand font-extrabold text-[#B8FF57] ml-1.5">
                      USDC
                    </span>
                  </>
                )}
              </div>

              <div className="inline-flex rounded-full bg-black/55 border border-white/[0.1] p-0.5 shrink-0">
                {(['NGN', 'USDC'] as const).map((unit) => {
                  const active = balanceUnit === unit;
                  return (
                    <button
                      key={unit}
                      type="button"
                      onClick={() => {
                        setBalanceUnit(unit);
                        try {
                          localStorage.setItem('spree_balance_unit', unit);
                        } catch {
                          // ignore storage errors
                        }
                      }}
                      className={`px-2.5 py-1 rounded-full text-[10px] font-bold tracking-wide transition cursor-pointer ${
                        active
                          ? 'bg-[#B8FF57] text-[#09090B]'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      {unit}
                    </button>
                  );
                })}
              </div>
            </div>

            {account.reservedBalanceUsd > 0 && (
              <div className="mt-1.5 text-[11px] text-amber-300 tabular-nums">
                {balanceUnit === 'NGN'
                  ? `₦${Math.round(account.reservedBalanceUsd * ngnPerUsd).toLocaleString()} pending`
                  : `${account.reservedBalanceUsd.toFixed(2)} USDC pending`}
              </div>
            )}

            <div className="mt-4 grid grid-cols-3 gap-1.5">
              {[
                { id: 'checkout', label: 'Checkout', icon: ShoppingBag },
                { id: 'add', label: 'Add', icon: ArrowDownLeft },
                { id: 'activity', label: 'Activity', icon: History },
              ].map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  onClick={() => setTab(id as 'checkout' | 'add' | 'activity')}
                  className={`py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    tab === id
                      ? 'bg-[#B8FF57] text-[#09090B]'
                      : 'bg-white/[0.05] text-zinc-300 hover:bg-white/[0.09]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* TAB 1: MERCHANT SITE CHECKOUT ONLY */}
          {tab === 'checkout' && (
            <div className="rounded-3xl bg-[#121216] border border-white/[0.08] p-4 space-y-3.5">
              {pendingTransfer && account.solanaNetwork === 'devnet' && (
                <div className="rounded-2xl border border-amber-400/30 bg-amber-400/10 p-3 space-y-2 text-xs">
                  <div className="flex items-center gap-1.5 font-bold text-amber-200">
                    <Clock className="w-3.5 h-3.5" />
                    Pending
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => void handleSimulateSettlement('payout_success')}
                      disabled={busy}
                      className="rounded-xl bg-[#B8FF57] text-[#09090B] py-1.5 text-[11px] font-bold cursor-pointer"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSimulateSettlement('payout_refund')}
                      disabled={busy}
                      className="rounded-xl bg-white/[0.08] text-white py-1.5 text-[11px] font-semibold cursor-pointer"
                    >
                      Refund
                    </button>
                  </div>
                </div>
              )}

              <div className="rounded-2xl bg-black/45 border border-white/[0.08] p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-white truncate">
                    {target.merchantName}
                  </span>
                  {detectedLookup && <CheckCircle2 className="w-4 h-4 text-[#B8FF57] shrink-0" />}
                </div>
                <div className="font-display text-2xl font-bold tabular-nums">
                  ₦{target.ngnAmount.toLocaleString()}
                </div>
                <div className="text-[10.5px] font-mono-code text-zinc-400">
                  + 1% fee (₦{targetFeeNgn.toLocaleString()}) · Total ₦
                  {targetTotalNgn.toLocaleString()}
                </div>
                {detectedLookup && (
                  <div className="text-[11px] text-zinc-400 truncate">
                    {detectedLookup.accountName}
                  </div>
                )}
              </div>

              {targetBelowMin ? (
                <div className="rounded-xl bg-red-500/12 border border-red-500/25 px-3 py-2 text-xs text-red-200">
                  Min ₦{MIN_TRANSFER_NGN.toLocaleString()}
                </div>
              ) : !hasEnoughForTarget ? (
                <button
                  type="button"
                  onClick={() => setTab('add')}
                  className="w-full rounded-2xl bg-amber-400/15 border border-amber-400/30 text-amber-200 py-3 text-xs font-bold cursor-pointer hover:bg-amber-400/20 transition"
                >
                  Balance too low · Add crypto →
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handlePayDetectedCheckout()}
                  disabled={busy}
                  className="w-full rounded-2xl bg-[#B8FF57] text-[#09090B] py-3.5 text-sm font-display font-bold hover:bg-[#c8ff7a] disabled:opacity-50 transition cursor-pointer"
                >
                  {busy ? 'Paying...' : `Pay ₦${target.ngnAmount.toLocaleString()}`}
                </button>
              )}
            </div>
          )}

          {/* TAB 2: ADD CRYPTO */}
          {tab === 'add' && (
            <div className="rounded-3xl bg-[#121216] border border-white/[0.08] p-4 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="font-display text-xs font-bold">Solana Address</span>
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

              <SolanaQrCard address={account.depositWalletAddress} />

              <button
                type="button"
                onClick={copyAddress}
                className="w-full text-left flex items-center gap-2.5 bg-black/55 border border-white/[0.1] hover:border-[#B8FF57]/50 rounded-2xl p-3 transition cursor-pointer"
              >
                <code className="font-mono-code text-[11px] break-all flex-1 text-zinc-200">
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

              <LiveRateBoard signals={guard?.signals ?? []} />

              <div className="rounded-xl bg-white/[0.04] border border-white/[0.09] px-3 py-2.5 text-[11px] text-zinc-300 leading-relaxed space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-white">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#B8FF57]" />
                    Solana Network Only
                  </span>
                  <span className="shrink-0 font-mono-code text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#B8FF57]/15 text-[#B8FF57] border border-[#B8FF57]/25">
                    1% fee
                  </span>
                </div>
                <p>
                  Deposit <strong className="text-white">SOL, USDC, or USDT</strong> on the{' '}
                  <strong className="text-[#B8FF57]">Solana network</strong> to this address to fund
                  your Spree account.
                </p>
              </div>

              {account.solanaNetwork === 'devnet' && (
                <div className="pt-2 border-t border-white/[0.07] flex gap-1.5">
                  <input
                    type="number"
                    min="1"
                    value={fundUsdAmount}
                    onChange={(e) => setFundUsdAmount(e.target.value)}
                    className="w-20 rounded-xl bg-black/50 border border-white/[0.1] px-2.5 py-1.5 text-xs font-bold tabular-nums text-white"
                  />
                  <button
                    type="button"
                    onClick={() => void handleDevnetDemoDeposit()}
                    disabled={busy}
                    className="flex-1 rounded-xl bg-[#B8FF57] text-[#09090B] py-1.5 text-[11px] font-bold cursor-pointer"
                  >
                    Test Top-Up (₦{Math.round(feePreview.netFundingUsd * ngnPerUsd).toLocaleString()})
                  </button>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: ACTIVITY */}
          {tab === 'activity' && (() => {
            const activityItems = [
              ...transfers.map((t) => ({
                kind: 'transfer' as const,
                id: t.id,
                ts: Date.parse(t.createdAt) || 0,
                transfer: t,
              })),
              ...fundings.map((f) => ({
                kind: 'funding' as const,
                id: f.id,
                ts: Date.parse(f.createdAt) || 0,
                funding: f,
              })),
            ].sort((a, b) => b.ts - a.ts);

            return (
              <div className="space-y-2 max-h-[300px] overflow-y-auto pr-0.5">
                {thenVsNow && (
                  <div className="rounded-2xl bg-[#B8FF57]/10 border border-[#B8FF57]/25 p-3 text-[11px] space-y-1">
                    <div className="flex justify-between font-bold text-[#B8FF57]">
                      <span>SOL Then vs Now</span>
                      <button
                        type="button"
                        onClick={() => setThenVsNow(null)}
                        className="text-zinc-300 underline cursor-pointer"
                      >
                        Close
                      </button>
                    </div>
                    <p className="text-zinc-200 leading-relaxed">{thenVsNow.plainEnglishSummary}</p>
                  </div>
                )}

                {activityItems.length === 0 && (
                  <div className="rounded-3xl bg-[#121216] border border-white/[0.08] p-8 text-center text-xs text-zinc-500">
                    No activity yet
                  </div>
                )}

                {activityItems.map((item) => {
                  if (item.kind === 'transfer') {
                    const t = item.transfer;
                    const badge = formatStatus(t.status);
                    const timeLabel = formatActivityTime(t.createdAt);
                    return (
                      <div
                        key={t.id}
                        className="rounded-2xl bg-[#121216] border border-white/[0.07] p-3 text-xs space-y-1.5"
                      >
                        <div className="flex justify-between items-start gap-2">
                          <div className="min-w-0">
                            <div className="font-semibold text-white truncate">{t.merchantName}</div>
                            {timeLabel && (
                              <div className="text-[10px] text-zinc-500 mt-0.5">{timeLabel}</div>
                            )}
                          </div>
                          <span className="font-display font-bold tabular-nums shrink-0">
                            ₦{t.ngnAmount.toLocaleString()}
                          </span>
                        </div>
                        <div className="flex justify-between items-center text-[11px]">
                          <button
                            type="button"
                            onClick={() =>
                              void client.getThenVsNow(t.id).then(setThenVsNow).catch(() => null)
                            }
                            className="text-[#B8FF57] hover:underline cursor-pointer"
                          >
                            SOL value →
                          </button>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${badge.style}`}>
                            {badge.label}
                          </span>
                        </div>
                      </div>
                    );
                  }

                  const f = item.funding;
                  const timeLabel = formatActivityTime(f.createdAt);
                  return (
                    <div
                      key={f.id}
                      className="rounded-2xl bg-[#121216] border border-white/[0.07] p-3 text-xs flex justify-between items-center gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-white">Added {f.asset}</div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-zinc-500 flex-wrap">
                          {timeLabel && <span>{timeLabel}</span>}
                          {timeLabel && <span>·</span>}
                          <a
                            href={f.explorerUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[11px] text-zinc-400 hover:text-[#B8FF57] inline-flex items-center gap-0.5"
                          >
                            Receipt <ExternalLink className="w-2.5 h-2.5" />
                          </a>
                        </div>
                      </div>
                      <div className="font-display font-bold text-[#B8FF57] tabular-nums shrink-0">
                        +₦{Math.round(f.netFundingUsd * ngnPerUsd).toLocaleString()}
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </>
      )}

      <footer className="mt-auto pt-3 border-t border-white/[0.08] flex items-center justify-between gap-2">
        <SpreeWordmark size="sm" />
        <a
          href="https://www.coingecko.com/en/api"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#15151B] border border-[#8DC63F]/40 hover:border-[#B8FF57] hover:bg-[#1B1B22] transition text-[10.5px] font-medium text-zinc-200"
        >
          <span className="w-2 h-2 rounded-full bg-[#8DC63F] shadow-[0_0_8px_rgba(141,198,63,0.8)] shrink-0" />
          <span>
            Data provided by <strong className="text-[#B8FF57] font-semibold">CoinGecko</strong>
          </span>
          <ArrowUpRight className="w-3 h-3 text-[#B8FF57]" />
        </a>
      </footer>
    </aside>
  );
}
