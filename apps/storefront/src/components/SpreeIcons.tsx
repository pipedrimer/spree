import React from 'react';

interface IconProps {
  className?: string;
}

/**
 * SPREE Custom Geometric Icon Set
 * All icons share SPREE's folded-note chamfered plane geometry (24° oblique cuts,
 * crisp 1.8px strokes, solid folded accents) so zero generic Lucide icons appear.
 */

export function SpreeChromeIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      {/* Chamfered extension aperture with folded-note center plane */}
      <polygon
        points="7,3 17,3 21,7 21,17 17,21 7,21 3,17 3,7"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="miter"
      />
      <path d="M12 3L16 9H21" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" />
      <path d="M3.5 14L9 14L6 20.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" />
      <polygon points="9.5,11 14,8.5 15.5,11 11,13.5" fill="currentColor" />
      <polygon points="8.5,13.5 13,11 14.5,13.5 10,16" fill="currentColor" fillOpacity="0.65" />
    </svg>
  );
}

export function SpreePlayIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      {/* Two folded layers forming a directional playback prism */}
      <polygon points="5,5 17,11.5 5,18" fill="currentColor" />
      <polygon
        points="9,8.5 20,12 9,15.5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="miter"
        fill="none"
      />
    </svg>
  );
}

export function SpreePauseIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <polygon points="6,5 10.5,4 10.5,19 6,20" fill="currentColor" />
      <polygon points="13.5,5 18,4 18,19 13.5,20" fill="currentColor" />
    </svg>
  );
}

export function SpreeReplayIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M5 10L8 5H17L20 9V16L16 19H8L5 16"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="square"
      />
      <polygon points="2,10 8.5,10 5,5.5" fill="currentColor" />
    </svg>
  );
}

export function SpreeArrowRightIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M4 12H18" stroke="currentColor" strokeWidth="2.1" strokeLinecap="square" />
      <path d="M13 6.5L19.5 12L13 17.5" stroke="currentColor" strokeWidth="2.1" strokeLinecap="square" />
    </svg>
  );
}

export function SpreeArrowLeftIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M20 12H6" stroke="currentColor" strokeWidth="2.1" strokeLinecap="square" />
      <path d="M11 6.5L4.5 12L11 17.5" stroke="currentColor" strokeWidth="2.1" strokeLinecap="square" />
    </svg>
  );
}

export function SpreeChevronLeftIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M15 5L8 12L15 19" stroke="currentColor" strokeWidth="2.2" strokeLinecap="square" />
    </svg>
  );
}

export function SpreeArrowUpRightIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M6 18L17.5 6.5" stroke="currentColor" strokeWidth="2.1" strokeLinecap="square" />
      <path d="M9.5 6H18V14.5" stroke="currentColor" strokeWidth="2.1" strokeLinecap="square" />
    </svg>
  );
}

export function SpreeArrowDownLeftIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M18 6L6.5 17.5" stroke="currentColor" strokeWidth="2.1" strokeLinecap="square" />
      <path d="M14.5 18H6V9.5" stroke="currentColor" strokeWidth="2.1" strokeLinecap="square" />
    </svg>
  );
}

export function SpreeHistoryIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M4.5 12A7.5 7.5 0 1 1 6.8 17.3" stroke="currentColor" strokeWidth="2" strokeLinecap="square" />
      <path d="M12 8V12.5L15 14.5" stroke="currentColor" strokeWidth="2" strokeLinecap="square" />
      <polygon points="3,10 3,15 8,14" fill="currentColor" />
    </svg>
  );
}

export function SpreeCheckIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M4.5 12.5L9.5 17.5L19.5 6.5" stroke="currentColor" strokeWidth="2.6" strokeLinecap="square" />
    </svg>
  );
}

export function SpreeConfirmedIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <polygon
        points="7,3 17,3 21,7 21,17 17,21 7,21 3,17 3,7"
        stroke="currentColor"
        strokeWidth="2"
      />
      <path d="M8 12.5L11 15.5L16.5 9" stroke="currentColor" strokeWidth="2.2" strokeLinecap="square" />
    </svg>
  );
}

/** Custom folded-note credit arrival icon (replaces generic Lightning Zap) */
export function SpreeCreditIcon({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <polygon points="3,10 15,4 20,9 8,15" fill="currentColor" />
      <polygon points="4,16 16,10 21,15 9,21" stroke="currentColor" strokeWidth="1.9" />
    </svg>
  );
}

/** Custom dual-currency NGN/USDC folded note toggle icon (pairs cleanly with SpreeCreditIcon) */
export function SpreeSwitchIcon({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <rect x="3" y="4" width="12" height="8" rx="1.5" stroke="currentColor" strokeWidth="1.9" />
      <rect x="9" y="12" width="12" height="8" rx="1.5" fill="currentColor" />
      <path d="M18 5.5L21 8.5M21 8.5L18 11" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" />
      <path d="M6 18.5L3 15.5M3 15.5L6 13" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" />
    </svg>
  );
}

export function SpreeQrIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <rect x="3" y="3" width="7" height="7" stroke="currentColor" strokeWidth="2" />
      <rect x="14" y="3" width="7" height="7" stroke="currentColor" strokeWidth="2" />
      <rect x="3" y="14" width="7" height="7" stroke="currentColor" strokeWidth="2" />
      <rect x="14" y="14" width="3" height="3" fill="currentColor" />
      <rect x="18" y="18" width="3" height="3" fill="currentColor" />
      <rect x="18" y="14" width="3" height="2.5" fill="currentColor" />
      <rect x="14" y="18" width="2.5" height="3" fill="currentColor" />
    </svg>
  );
}

export function SpreeBagIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <polygon points="5,8 19,8 20.5,21 3.5,21" stroke="currentColor" strokeWidth="2" />
      <path d="M9 8V6C9 4.3 10.3 3 12 3C13.7 3 15 4.3 15 6V8" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}

export function SpreeCardIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <rect x="3" y="5" width="18" height="14" rx="2" stroke="currentColor" strokeWidth="2" />
      <path d="M3 10H21" stroke="currentColor" strokeWidth="2" />
      <rect x="6" y="14" width="5" height="2" fill="currentColor" />
    </svg>
  );
}

export function SpreeBankIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <polygon points="12,3 21,8 3,8" stroke="currentColor" strokeWidth="2" />
      <path d="M6 11V17M10 11V17M14 11V17M18 11V17M3 20H21" stroke="currentColor" strokeWidth="2" strokeLinecap="square" />
    </svg>
  );
}

export function SpreePhoneIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <rect x="6.5" y="2.5" width="11" height="19" rx="2" stroke="currentColor" strokeWidth="2" />
      <rect x="10.5" y="17.5" width="3" height="1.8" fill="currentColor" />
    </svg>
  );
}

export function SpreeMailIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <rect x="3" y="5" width="18" height="14" rx="2" stroke="currentColor" strokeWidth="2" />
      <path d="M3.5 7L12 13L20.5 7" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}

export function SpreeClockIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <polygon points="7,3 17,3 21,7 21,17 17,21 7,21 3,17 3,7" stroke="currentColor" strokeWidth="2" />
      <path d="M12 7.5V12.5L15.5 14.5" stroke="currentColor" strokeWidth="2" strokeLinecap="square" />
    </svg>
  );
}

export function SpreeCopyIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <rect x="8.5" y="8.5" width="11.5" height="11.5" rx="1.5" stroke="currentColor" strokeWidth="2" />
      <path d="M5.5 15.5H4.5C3.7 15.5 3 14.8 3 14V4.5C3 3.7 3.7 3 4.5 3H14C14.8 3 15.5 3.7 15.5 4.5V5.5" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}

export function SpreeRefreshIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M4.5 12A7.5 7.5 0 0 1 17.5 6.8L19.5 8.5" stroke="currentColor" strokeWidth="2" strokeLinecap="square" />
      <path d="M19.5 12A7.5 7.5 0 0 1 6.5 17.2L4.5 15.5" stroke="currentColor" strokeWidth="2" strokeLinecap="square" />
      <polygon points="19.5,4 19.5,9 14.5,9" fill="currentColor" />
      <polygon points="4.5,20 4.5,15 9.5,15" fill="currentColor" />
    </svg>
  );
}

export function SpreeHelpIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <polygon points="7,3 17,3 21,7 21,17 17,21 7,21 3,17 3,7" stroke="currentColor" strokeWidth="2" />
      <path d="M9.5 9.2C9.8 7.8 10.9 7 12.2 7C13.8 7 14.8 7.9 14.8 9.2C14.8 10.4 13.9 11 12.6 11.7L12 12.2V14" stroke="currentColor" strokeWidth="2" strokeLinecap="square" />
      <rect x="11" y="16.2" width="2" height="2" fill="currentColor" />
    </svg>
  );
}

export function SpreeLogoutIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M13 4H5V20H13" stroke="currentColor" strokeWidth="2" strokeLinecap="square" />
      <path d="M10 12H20M16.5 8.5L20 12L16.5 15.5" stroke="currentColor" strokeWidth="2" strokeLinecap="square" />
    </svg>
  );
}

export function SpreeBrandNoteIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <polygon points="4,9 15,3 20,9 9,15" fill="currentColor" />
      <polygon points="4,15 15,9 20,15 9,21" fill="currentColor" fillOpacity="0.45" />
    </svg>
  );
}
