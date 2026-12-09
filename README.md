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

## Screenshots

### 1. Instant One-Tap Checkout on Nigerian Payment Gateways
![SPREE Instant One-Tap Checkout](cws-assets/01-instant-checkout.png)

### 2. Five-Step Consumer Flow (Email OTP -> Solana QR -> Bank Transfer -> Pay -> Paid)
![How SPREE Works](cws-assets/02-how-it-works.png)

### 3. Permanent Solana Wallet, Live CoinGecko Rates & NGN/USDC Switcher
![SPREE Solana Wallet & Live CoinGecko NGN/USDC Rates](cws-assets/03-wallet-and-rates.png)

---

## How CoinGecko API is Used

All market data runs server-side in [`apps/api/src/services/coingecko.ts`](apps/api/src/services/coingecko.ts) via the **CoinGecko Pro API** (`https://pro-api.coingecko.com/api/v3` with `x-cg-pro-api-key`), featuring in-flight request coalescing, TTL caching, and **`Data provided by CoinGecko`** attribution across the extension, website, and API:

| Feature | CoinGecko Endpoint | Purpose |
|---|---|---|
| **Live `₦ NGN ↔ USD/Crypto` Checkout Engine** | `GET /simple/price` | Powers live NGN-to-USD quotes, `₦` / `USDC` balance switching, and exact `USDC`, `USDT`, and `SOL` equivalents on every checkout. |
| **Peg & Volatility Health Guard** | `GET /onchain/networks/solana/tokens/{address}/pools` + `GET /simple/price` | Monitors Solana DEX pool liquidity (`reserve_in_usd`), stablecoin `$1` peg deviation, and 24h `SOL` volatility in Naira. |
| **Solana Deposit Wallet Scanner** | `GET /onchain/wallets/{address}/balances?networks=solana` | Values wallet token holdings directly in `₦ NGN` with Solana RPC fallback. |
| **Receipt "SOL Then vs Now" & Sparkline** | `GET /coins/solana/market_chart?vs_currency=usd&days=7` + `GET /simple/price` | Snapshots `SOL/USD` and `NGN/USD` at checkout so users can compare what their order cost in `SOL` then vs today. |

---

## How Solana is Used

- **Per-User Dedicated Solana Deposit Wallets ([`solana.ts`](apps/api/src/services/solana.ts)):** When a user signs up, SPREE generates a unique `@solana/web3.js` `Keypair` and stores its private key encrypted with **AES-256-GCM** in Neon Postgres. Users see their permanent Base58 Solana address and QR code in the `Add` tab with zero browser wallet extensions required.
- **Helius Mainnet Enhanced Webhooks (~2s Detection) ([`helius.ts`](apps/api/src/services/helius.ts)):** Every new user's deposit address is automatically synced to SPREE's Helius Mainnet Enhanced Webhook, triggering immediate deposit detection alongside a background watcher safety sweep ([`watcher.ts`](apps/api/src/services/watcher.ts)).
- **Gas-Sponsored Atomic Dual-Transfer Sweep:** When `USDC`, `USDT`, or `SOL` arrives, `sweepGeneratedWalletSplit` sponsors transaction fees from SPREE's hot wallet (`SPREE_HOT_WALLET_SECRET`) so users sending pure `USDC` or `USDT` from exchanges never need `SOL` for gas. In one atomic Solana transaction, it routes **99%** to `SPREE_FUNDING_VAULT_ADDRESS` and **1%** deposit fee to `SPREE_TREASURY_WALLET_ADDRESS` (clamped to exact on-chain raw token units).
- **Replay Protection:** `funding_transactions.deposit_signature` enforces a `UNIQUE` database constraint so on-chain deposits can never be double-credited.
- **Mainnet Settlement:** When a shopper taps **Pay with SPREE**, the backend settles exact Naira via PAJ Cash by fulfilling Mainnet `USDC` (`EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`) from the hot wallet while the ledger atomically updates `AVAILABLE -> RESERVED -> SETTLED / REFUNDED`.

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

## What Was Built From Dec 1 Onwards

SPREE was built from scratch starting **December 7, 2026** (100% of the codebase, extension, backend, landing page, and production infrastructure was built between Dec 7 and Dec 9, 2026):

- **Dec 7, 2026: Core Engine, Extension & Mainnet Integration**
  - Monorepo scaffold (`packages/shared`, `apps/api`, `apps/extension`, `apps/storefront`).
  - CoinGecko Pro live NGN quote engine, DEX pool peg/volatility guard, wallet valuation scanner, and `"SOL Then vs Now"` receipt comparison.
  - Per-user Solana deposit wallets (AES-256-GCM), gas-sponsored atomic sweeps, automatic deposit watcher, and PAJ Cash / Nomba NGN payout rails with atomic double-entry ledger & auto-refunds.
  - Manifest V3 Chrome Extension with cross-origin iframe checkout detection (`all_frames: true`), 3D flying banknotes floating pill, and auto-click merchant confirmation.
- **Dec 8, 2026: Production Hardening, Auth, Branding & Chrome Web Store Launch**
  - Migrated to **Managed Neon Postgres** (`FOR UPDATE` row locks), **Neon Better Auth** 6-digit passwordless OTP + Ed25519 JWTs, and **Helius Mainnet Enhanced Webhooks**.
  - Verified custom domain **`spendingspree.xyz`** on Netlify + Resend DNS and shipped branded **Resend** emails (`auth@spendingspree.xyz`).
  - Built and deployed **`https://spendingspree.xyz`** (landing page, `/demo`, `/privacy`), Chrome Web Store graphic assets (`cws-assets/`), and published **SPREE** live on the **Chrome Web Store** (`oepgblndfcmcjjapgfepgcgmfbbjnjjj`).
- **Dec 8–9, 2026: Live Checkout Polish, Email Receipts & Motion Walkthrough**
  - Instant local balance cache (zero `₦0` flash), chronological Activity timeline with local timestamps, email-first sign-in (preserving returning user names), and **1% deposit + 1% transaction fee** split with `+₦80` NGN quote offset.
  - Expanded gateway/store allowlist to **52 domains** (adding `pay.nomba.com`, `moniepoint.com`, `habaripay.com`, etc.), Top-Layer `popover="manual"` overlay, and `Orokam Microfinance Bank Ltd` / `Nombank MFB` bank mapping (`v2.0.2`).
  - Hardened `/api/webhooks/paj`, `/api/webhooks/nomba`, and `/api/paj/*` (`ADMIN_API_KEY`); added automated **Deposit**, **Payment**, and **Refund** email receipts; replaced `/demo` with a 25-second 5-scene coded motion walkthrough; and added `@blockchainbardd` Telegram support.

---

## Usage Example

### Fetch a Live NGN -> USDC Checkout Quote
```bash
curl "https://spree-api-production.up.railway.app/api/market/quote?amount=10000&currency=NGN"
```
Sample response:
```json
{
  "fiatCurrency": "NGN",
  "ngnAmount": 10000,
  "usdEquivalent": 6.97,
  "feeBps": 100,
  "feeNgn": 100,
  "feeUsd": 0.07,
  "totalNgnWithFee": 10100,
  "totalUsdWithFee": 7.04,
  "ngnPerUsdRate": 1435.25
}
```

### Pay a Nigerian Checkout in 1 Tap
1. Install **SPREE** from the [Chrome Web Store](https://chromewebstore.google.com/detail/spree/oepgblndfcmcjjapgfepgcgmfbbjnjjj) and sign in with your 6-digit email code.
2. Fund your permanent Solana address (`Add` tab) with `USDC`, `USDT`, or `SOL`.
3. Open any supported Nigerian store checkout, select **Pay with Bank Transfer**, and tap **Pay with SPREE** when the floating pill appears.

---

## Contributing, License & Contact

- **Contributing:** Pull requests are welcome! Fork the repo, create a feature branch, run `npm test` to verify all 11 API tests pass, and open a PR.
- **License:** Distributed under the [MIT License](LICENSE).
- **Attribution:** Market prices, live `NGN/USD` rates, Solana DEX pool liquidity, wallet valuations, and 7-day SOL historical charts are **Data provided by [CoinGecko](https://www.coingecko.com/en/api)**.
- **Bug Reports & Support:** Message us on Telegram at **[@blockchainbardd](https://t.me/blockchainbardd)** or open an issue on GitHub.
