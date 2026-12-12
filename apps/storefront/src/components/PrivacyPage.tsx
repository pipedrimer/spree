import React from 'react';
import { SpreeArrowLeftIcon } from './SpreeIcons';

interface PrivacyPageProps {
  onNavigate: (path: string) => void;
}

export function PrivacyPage({ onNavigate }: PrivacyPageProps) {
  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)] px-4 sm:px-6 py-10">
      <div className="max-w-3xl mx-auto">
        <header className="flex items-center justify-between mb-8">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="min-h-[44px] inline-flex items-center gap-2 px-2 text-sm font-semibold text-[var(--text-muted)] hover:text-white transition cursor-pointer"
          >
            <SpreeArrowLeftIcon className="w-4 h-4" />
            Back to SPREE
          </button>
          <div className="flex items-center gap-2.5">
            <svg width="26" height="26" viewBox="12 10 40 44" fill="none" aria-hidden="true">
              <path d="M16 26L38 14L48 26L26 38L16 26Z" fill="#B8FF57" />
              <path d="M16 38L38 26L48 38L26 50L16 38Z" fill="#FFFFFF" />
            </svg>
            <span className="spree-wordmark text-base">
              <span className="text-[var(--accent)]">SP</span>
              <span className="text-white">REE</span>
            </span>
          </div>
        </header>

        <main className="rounded-2xl bg-[var(--surface)] border border-[var(--line)] p-6 sm:p-10 space-y-6">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
              SPREE Privacy Policy
            </h1>
            <p className="text-sm text-[var(--text-muted)] mt-2">
              Last updated December 2026 for the SPREE Chrome Extension and spendingspree.xyz.
            </p>
          </div>

          <p className="text-base text-zinc-200 leading-relaxed max-w-[65ch]">
            SPREE lets shoppers pay Nigerian online merchant bank-transfer checkouts (such as
            Paystack, Flutterwave, Korapay, Monnify, Squad, and supported stores including Jumia,
            Jiji, Konga, and Chowdeck) using a Solana-funded balance. This Privacy Policy describes
            what data SPREE collects, why it is collected, and how it is protected.
          </p>

          <section className="space-y-2.5">
            <h2 className="font-display text-lg font-bold text-white">
              1. Information We Collect
            </h2>
            <ul className="space-y-2 text-base text-[var(--text-muted)] list-disc pl-5 leading-relaxed max-w-[65ch]">
              <li>
                <strong className="text-zinc-100">Account Information:</strong> Your full name and
                email address used for passwordless 6-digit email verification, transaction
                receipts, and sender reference on merchant payouts.
              </li>
              <li>
                <strong className="text-zinc-100">Wallet and Transaction Records:</strong> Your
                SPREE-generated Solana deposit address, incoming crypto deposits (USDC, USDT, SOL),
                and outbound Nigerian Naira (NGN) checkout payment records (merchant name,
                destination bank, 10-digit virtual account number, amount, and settlement
                reference).
              </li>
              <li>
                <strong className="text-zinc-100">Active Checkout Page Context:</strong> On
                supported merchant checkout pages, SPREE reads only the displayed bank-transfer
                checkout box (bank name, 10-digit account number, and exact NGN total) to show a
                live conversion quote and submit your transfer only when you explicitly click{' '}
                <strong className="text-zinc-100">Pay Now</strong>.
              </li>
            </ul>
          </section>

          <section className="space-y-2.5">
            <h2 className="font-display text-lg font-bold text-white">
              2. How We Use Information
            </h2>
            <ul className="space-y-2 text-base text-[var(--text-muted)] list-disc pl-5 leading-relaxed max-w-[65ch]">
              <li>
                Authenticate your session via passwordless 6-digit email verification codes and
                signed Ed25519 JWT tokens.
              </li>
              <li>
                Detect incoming Solana deposits to your dedicated deposit address and credit your
                SPREE spending balance.
              </li>
              <li>Fetch live crypto-to-NGN conversion rates via the CoinGecko API.</li>
              <li>
                Verify destination merchant bank accounts and settle instant Naira payouts when you
                confirm a checkout payment.
              </li>
            </ul>
          </section>

          <section className="space-y-2.5">
            <h2 className="font-display text-lg font-bold text-white">
              3. Data Sharing and Limited Use
            </h2>
            <p className="text-base text-[var(--text-muted)] leading-relaxed max-w-[65ch]">
              SPREE <strong className="text-zinc-100">never sells, rents, or shares</strong> your
              personal data or browsing history with advertisers, data brokers, or unrelated third
              parties. We transmit only the minimum transaction fields required to our licensed NGN
              settlement rails, public Solana RPC and webhook infrastructure, and authentication
              provider solely to fulfill payments you explicitly initiate.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="font-display text-lg font-bold text-white">
              4. Storage and Security
            </h2>
            <p className="text-base text-[var(--text-muted)] leading-relaxed max-w-[65ch]">
              Your extension session token and preferences are stored locally in Chrome&apos;s{' '}
              <code className="text-zinc-200 font-mono-code text-sm">chrome.storage.local</code>.
              All traffic between the extension and the SPREE API is encrypted over HTTPS, and
              server-side deposit wallet keys are encrypted at rest with AES-256-GCM.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="font-display text-lg font-bold text-white">
              5. Contact and Data Deletion
            </h2>
            <p className="text-base text-[var(--text-muted)] leading-relaxed max-w-[65ch]">
              For user support, reach us on Telegram at{' '}
              <a
                href="https://t.me/blockchainbardd"
                target="_blank"
                rel="noreferrer"
                className="font-semibold text-[var(--accent)] hover:underline"
              >
                @blockchainbardd
              </a>
              . To export or permanently delete your account and associated records, email{' '}
              <strong className="text-zinc-100">auth@spendingspree.xyz</strong> or{' '}
              <strong className="text-zinc-100">dvdstephen1@gmail.com</strong> with the subject line{' '}
              <em>SPREE Data Deletion Request</em>.
            </p>
          </section>
        </main>
      </div>
    </div>
  );
}
