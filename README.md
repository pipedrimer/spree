# SPREE: Spend Solana Crypto on Any Nigerian Online Checkout

> **Shop your favorite Nigerian platforms with crypto.**  
> Sign in with a 6-digit email code, fund your permanent Solana deposit address with **USDC**, **USDT**, or **SOL**, and pay any Nigerian online bank-transfer checkout in **one tap**, settled directly in **Naira (NGN)** with zero wallet popups and zero merchant integration required.

### Live Production Links

| Resource | Live URL |
|---|---|
| **Chrome Web Store** | [`Install SPREE on Chrome`](https://chromewebstore.google.com/detail/spree/oepgblndfcmcjjapgfepgcgmfbbjnjjj) |
| **Website** | [`https://spendingspree.xyz`](https://spendingspree.xyz) |
| **25s Product Walkthrough** | [`https://spendingspree.xyz/demo`](https://spendingspree.xyz/demo) |
| **Privacy Policy** | [`https://spendingspree.xyz/privacy`](https://spendingspree.xyz/privacy) |
| **Production API** | [`https://spree-api-production.up.railway.app/api/health`](https://spree-api-production.up.railway.app/api/health) |
| **Support (Telegram)** | [`@blockchainbardd`](https://t.me/blockchainbardd) |

---

## Core Thesis

> *"We don't have to wait for TradFi to integrate crypto before we can use crypto to shop on their platforms."*

In Nigeria, millions of consumers earn, save, and hold **Solana** assets (`USDC`, `USDT`, `SOL`), yet almost no mainstream Nigerian e-commerce store accepts crypto natively. At the same time, **virtually every Nigerian online checkout** (**Paystack, Korapay, Nomba, Flutterwave, Monnify, Squad, Interswitch, Remita, OPay, PalmPay**, and more) generates a one-time **10-digit NUBAN Bank Transfer** account.

**SPREE bridges the two seamlessly:**
1. Shoppers never connect Phantom or sign browser wallet popups.
2. Shoppers never copy-paste account numbers or leave checkout to use P2P chats.
3. Merchants receive **100% of the exact Naira checkout total** over standard Nigerian bank rails, without ever knowing crypto was used.

---

## How SPREE Works (5 Simple Steps)

1. **Email-First 6-Digit Sign-In:** Enter your email to receive a branded 6-digit verification code (`auth@spendingspree.xyz`). First-time users enter their name once; returning users sign right back in without re-entering their name.
2. **Permanent Solana Deposit Address:** SPREE generates a dedicated Solana address (`USDC`, `USDT`, `SOL`) with a scannable QR code. Send funds from any wallet or exchange. Helius Mainnet webhooks detect deposits in ~2 seconds, sponsor gas, deduct a **1% deposit fee**, and credit your spending balance automatically.
3. **Shop Any Nigerian Store:** Browse Jumia, Jiji, Konga, Chowdeck, Bumpa, Selar, Air Peace, or any store using supported Nigerian payment gateways.
4. **Pick Bank Transfer:** Choose **Pay with Bank Transfer** at checkout. SPREE's Manifest V3 content script reads the bank name, 10-digit NUBAN, and exact `₦` total, and floats the **Pay with SPREE** pill in Chrome's Top Layer.
5. **1-Tap Settle & Receipt:** Confirm once. SPREE adds a transparent **1% transaction fee on top** (so merchants always receive the exact Naira total), settles the transfer, auto-clicks `"I've sent the money"` hands-free, and emails you a branded receipt.

---

## End-to-End Architecture

```text
  [Shopper Wallet / Exchange]
        |  USDC / USDT / SOL (Solana Mainnet)
        v
  [User Solana Deposit Address] ---> [Helius Enhanced Webhook (~2s) + Watcher]
                                            |
                                            | Atomic Sweep (99% Vault / 1% Treasury)
                                            v
                                  [Neon Postgres Double-Entry Ledger]
                                            |
  [Nigerian Checkout Page]                  | 1-Tap Pay (1% fee on top)
  (52+ Domains + All Iframes)               v
        |                     [CoinGecko Pro Live NGN Quote + +₦80 Rate]
        | Detects NUBAN & ₦                 |
        +-----------------------------------+
                                            v
                            [PAJ Production / Nomba NIP Payout]
                                            |
                 +--------------------------+--------------------------+
                 | (TRANSFER_SUCCESS)                                  | (FAILED / REFUND)
                 v                                                     v
     [Merchant Receives Exact ₦]                         [100% USD + Fee Auto-Restored]
     [Auto-Clicks Confirm Button]                                      |
                 |                                                     |
                 +----------------------+------------------------------+
                                        v
                     [Branded Resend Email Receipt Sent]
```

---

## Deep CoinGecko Pro API Integration

All market data runs server-side in [`apps/api/src/services/coingecko.ts`](apps/api/src/services/coingecko.ts) via the **CoinGecko Pro API** (`https://pro-api.coingecko.com/api/v3` with `x-cg-pro-api-key`), featuring in-flight request coalescing, TTL caching, and **`Data provided by CoinGecko`** attribution across the extension, website, and API:

| Feature | CoinGecko Endpoint | Purpose |
|---|---|---|
| **Live `₦ NGN ↔ USD/Crypto` Checkout Engine** | `GET /simple/price` | Powers live NGN-to-USD quotes, `₦` / `USDC` balance switching, and exact `USDC`, `USDT`, and `SOL` equivalents on every checkout. |
| **Peg & Volatility Health Guard** | `GET /onchain/networks/solana/tokens/{address}/pools` + `GET /simple/price` | Monitors Solana DEX pool liquidity (`reserve_in_usd`), stablecoin `$1` peg deviation, and 24h `SOL` volatility in Naira. |
| **Solana Deposit Wallet Scanner** | `GET /onchain/wallets/{address}/balances?networks=solana` | Values wallet token holdings directly in `₦ NGN` with Solana RPC fallback. |
| **Receipt "SOL Then vs Now" & Sparkline** | `GET /coins/solana/market_chart?vs_currency=usd&days=7` + `GET /simple/price` | Snapshots `SOL/USD` and `NGN/USD` at checkout so users can compare what their order cost in `SOL` then vs today. |

---

## Production Stack & Security Highlights

- **Manifest V3 Chrome Extension ([`apps/extension`](apps/extension)):**
  - Strict Chrome Web Store permissions (`host_permissions` scoped exclusively to `https://spree-api-production.up.railway.app/*`, explicit 52-domain Nigerian gateway & store coverage with `all_frames: true`).
  - Top-Layer `popover="manual"` overlay so secured payment modals (e.g. `pay.nomba.com`) never block clicks.
  - Instant cached balance hydration in `chrome.storage.local` (zero `₦0` flash on popup open) and unified newest-first Activity timeline with local timestamps.
- **Ledger, Auth & Security ([`apps/api`](apps/api)):**
  - **Managed Neon Postgres** with `SELECT ... FOR UPDATE` row-level balance locks and atomic `AVAILABLE -> RESERVED -> SETTLED / REFUNDED` transitions.
  - **Neon Better Auth + Ed25519 JWTs** for passwordless 6-digit OTP verification, enforcing bearer token ownership checks on all user endpoints.
  - **Branded Transactional Emails (Resend + `auth@spendingspree.xyz`):** Sends dark Obsidian/Electric Lime HTML emails for **Sign-In OTPs**, **Deposits**, **Completed Payments**, and **Automatic Refunds**.
  - **Hardened Webhooks & Admin Routes:** Ed25519 signature verification on Neon Auth webhooks, Bearer secret check on Helius webhooks, live PAJ order status re-verification on `/api/webhooks/paj`, HMAC verification on `/api/webhooks/nomba`, and `ADMIN_API_KEY` protection on `/api/paj/*` operator endpoints.
- **Payout Rails ([`paj.ts`](apps/api/src/services/paj.ts) & [`nomba.ts`](apps/api/src/services/nomba.ts)):**
  - Supports **PAJ Cash Production** (710-bank live Nigerian directory, live NUBAN verification, USDC-to-NGN offramp, virtual-account bank auto-probing including `PAYSTACK-TITAN`, `STERLING BANK`, `Nombank MFB`, and `Orokam Microfinance Bank Ltd`), **Nomba API**, and a zero-config **Local Simulator** for offline testing.

---

## Repository Structure

```text
spree/
├── packages/shared/       # Shared TypeScript types, fee calculators (1% deposit + 1% tx), & helpers
├── apps/api/              # Fastify API, Neon Postgres ledger, CoinGecko Pro, Solana/Helius, PAJ/Nomba, Resend emails
├── apps/extension/        # Chrome Manifest V3 extension (popup + background worker + Top-Layer content script)
├── apps/storefront/       # spendingspree.xyz landing page, 25s motion-design /demo walkthrough, & /privacy
├── mobile/                # Standalone Expo React Native plan & scaffold (Shop Browser + Wallet + Activity)
├── cws-assets/            # Chrome Web Store icons, 1280x800 screenshots, promo tiles, & X launch cards
├── DEMO_PLAN.md           # Hackathon pitch & live recording runbook
└── FUTURE_UPGRADES.md     # Upcoming BIP39 HD derivation & Jupiter auto-swap roadmap
```

---

## Local Quick Start & Tests

### Prerequisites
- **Node.js 22+** (`node -v`)

### 1. Install & Configure
```bash
npm install
cp .env.example .env
```
Add your CoinGecko API key in `.env`:
```env
COINGECKO_API_KEY=CG-xxxxxxxxxxxxxxxx
COINGECKO_API_PLAN=pro
```
*(Leave `DATABASE_URL` and `PAJ_API_KEY` blank for local dev to automatically use in-memory/SQLite storage and the built-in Local Nomba Simulator.)*

### 2. Run API & Storefront Locally
```bash
npm run build -w @spree/shared
npm run dev
```
- **API Health:** `http://localhost:4000/api/health`
- **Website & Motion Demo:** `http://localhost:5173`

### 3. Load Unpacked Extension Locally
```bash
npm run build:extension
```
1. Open Chrome and navigate to `chrome://extensions`.
2. Turn on **Developer mode**, click **Load unpacked**, and select `apps/extension/dist`.
3. To pack the strict Chrome Web Store production zip (`spree-chrome-webstore-v<version>.zip`), run:
```bash
npm run pack:cws
```

### 4. Run Automated Tests
```bash
npm test
```
Runs the full Vitest suite (`apps/api/src/__tests__/ledger-and-api.test.ts`: **11 tests** covering fee math, idempotent deposits, atomic transfers, auto-refunds, Neon Better Auth JWT enforcement, Helius/PAJ/Nomba webhook security, CoinGecko `+₦80` quotes, and exact-once email receipts).

---

## Attribution & Support

- Market prices, live `NGN/USD` rates, Solana DEX pool liquidity, wallet valuations, and 7-day SOL historical charts are **Data provided by [CoinGecko](https://www.coingecko.com/en/api)**.
- Need help or want to test SPREE? Reach us on Telegram at **[@blockchainbardd](https://t.me/blockchainbardd)**.
