# SPREE — Hackathon Demo & Pitch Plan

> **Target Event:** CoinGecko × Superteam Long Tail Hackathon (Consumer Track)  
> **Deadline:** December 15, 2026  
> **Core Thesis (Key Pitch Line):** *"We don't have to wait for TradFi to integrate crypto before we can use crypto to shop on their platforms."*  
> **Core Tagline:** *Shop your favorite Nigerian platforms with crypto — any online checkout, instant crypto payment, zero wallet popups.*

---

## 1. Why Judges Will Love SPREE (Scoring Alignment)

| Judging Pillar | How SPREE Wins |
|---|---|
| **Real Consumer Utility** | Solves a massive daily pain in Nigeria: spending Solana crypto (`USDC` / `USDT` / `SOL`) on **any** Nigerian online store without P2P scams, frozen bank accounts, or waiting for merchants to integrate crypto. |
| **Zero-Friction UX** | No Phantom/Solflare wallet connect popups, no seed phrases, no manual "Claim Deposit" buttons, no shopper OTPs. Name + Email → QR deposit → 1-tap checkout → auto-clicks `"I've sent the money"` hands-free. |
| **Deep CoinGecko API Integration (4 Features)** | 1. Live `₦ NGN ↔ USD/SOL/USDC/USDT` checkout pricing<br>2. Branded Live Rate Board (`USDC`, `USDT`, `SOL`)<br>3. Solana DEX Pool Peg & Volatility Health Guard<br>4. Receipt **"SOL Then vs Now"** comparison + 7-day sparkline — with crisp `Data provided by CoinGecko` attribution throughout. |
| **Real Mainnet + Real Naira Proof** | Not a Devnet toy — runs live on **Solana Mainnet** with real automated gas-sponsored sweeps and real Naira bank settlement across **25+ Nigerian payment gateways**. |
| **Distinctive Brand & Craft** | Editorial Electric Lime & Obsidian identity, custom Folded Note logo, diagonal-split `SPREE` wordmark, and signature **3D flying banknotes** floating checkout pill & celebration burst. |

---

## 2. Pre-Demo Preparation Checklist (30 Mins Before Recording / Live Pitch)

### Technical Checks
- [ ] **Live Servers Running:** Confirm `apps/api` (`http://localhost:4000` or hosted HTTPS URL) prints:
  `nomba=paj-production | solana=mainnet-beta | coingecko=pro`
- [ ] **Hot Wallet Funded:** Confirm `EmcPpPMGYDD74zykoMRbs3eDqXoi9ZEvv2Svgwg21ENb` has:
  - At least `0.015 SOL` (for sweeping gas fees)
  - Enough `USDC` buffer for your live Mainnet Naira checkout test (e.g. `₦1,000–₦5,000` test order = `$1–$4 USDC`).
- [ ] **Chrome Extension Freshly Reloaded:** Click **Reload (↻)** on **SPREE** in `chrome://extensions` and pin the Folded Note icon to the Chrome toolbar.
- [ ] **Two Browser Profiles Ready (Optional Pro Move):**
  - **Profile A (Fresh Sign-Up):** Signed out so you can show the branded editorial sign-up screen in 5 seconds.
  - **Profile B (Pre-Funded Live Account):** Already funded with e.g. `₦15,000+` so you don't wait for exchange withdrawal confirmations during a live stage pitch.
- [ ] **Live Test Tabs Pre-Opened:**
  1. **Tab 1:** A **real live Nigerian store** using Paystack / Selar / Bumpa / Flutterwave (add a `₦1,000–₦2,500` real item — e.g. airtime, digital ebook on Selar, or small real product — and pause right on the "Pay with Bank Transfer" modal!).
  2. **Tab 2:** SPREE Checkout Playground (`http://localhost:5173` or hosted Netlify URL) as a fast backup showing Paystack / Flutterwave / Korapay switching cleanly.
- [ ] **Clean Recording Setup:**
  - Hide browser bookmarks bar (`Ctrl+Shift+B`), close unrelated tabs, enable Do Not Disturb, record at **1080p 60fps** (OBS or Loom/Screen Studio) so the **3D money-spray animation** looks silky smooth!

---

## 3. Shot-by-Shot Demo Video Script (2 Mins 30 Secs Ideal)

### `0:00 – 0:20` · The Hook (Problem Statement)
- **Visual:** Show a Nigerian online checkout (Paystack / Flutterwave / Selar) asking for a Naira bank transfer.
- **Voiceover:**
  > *"Millions of Nigerians earn, save, and trade in Solana crypto — yet try buying anything online in Nigeria today. Zero stores accept SOL or USDC. **We don't have to wait for TradFi to integrate crypto before we can use crypto to shop on their platforms.** We built **SPREE** so you can spend crypto on every Nigerian site that already exists — right now."*

### `0:20 – 0:50` · Branded 10-Second Onboarding + Solana QR Deposit
- **Visual:** Click the pinned **SPREE** Folded Note icon in Chrome.
  - Pause 2 seconds on the Electric Lime editorial sign-up card (**"Spend crypto like cash"** / *"Shop your favorite Nigerian platforms with crypto"*).
  - Type Name + Email → click **Get Started**.
  - Land directly on the **`Add`** tab: show the **scannable Solana QR barcode**, click to copy the Solana address, and highlight the branded **Live Rates (`USDC` / `USDT` / `SOL`)** powered by CoinGecko.
- **Voiceover:**
  > *"No Phantom popups. No seed phrases. Enter your name and email, and SPREE generates your personal Solana deposit address instantly. Scan the QR from Binance, Bybit, or Phantom — send USDC, USDT, or SOL. Our background watcher detects it on Solana Mainnet in seconds, sponsors the gas, and credits your Naira spending balance automatically."*

### `0:50 – 1:10` · Live Auto-Credit Proof (Optional 10s Fast-Forward Cut)
- **Visual:** Show a quick split/cut of sending real `USDC` on Solana Mainnet → 12 seconds later the SPREE balance bar updates live in Naira (`₦...`) with **zero "Claim" button clicked**.
- **Voiceover:**
  > *"No manual claiming. Your balance updates in Naira automatically at live CoinGecko rates."*

### `1:10 – 1:55` · The Magic Moment — Real Nigerian Site Checkout + 3D Money Spray
- **Visual:** Switch to the **real Nigerian merchant checkout** (Paystack / Selar / Flutterwave) → click **"Pay with Bank Transfer"**.
  - Immediately, the bottom-right **`PAY WITH SPREE`** pill with **3D flying banknotes** appears!
  - Hover over the pill (1 second so judges see the 3D money-spray motion) → click to open the sleek Obsidian + Lime checkout modal showing the **verified merchant**, **sculpted hero `₦` total**, and **Spree Balance**.
  - Click **`Pay ₦X →`** → **14-bill 3D money-spray burst fires across the modal!**
  - Wait a few seconds → **`Paid! Order confirmed.`** → SPREE **auto-clicks `"I've sent the money"` hands-free** → the merchant checkout flips to **Payment Successful / Order Confirmed!**
- **Voiceover:**
  > *"Now watch what happens on any Nigerian site. Open Bank Transfer on Paystack, Flutterwave, Korapay, Squad, Interswitch — over 25 Nigerian gateways — and SPREE pops right up. One click to pay... real Naira lands in the merchant's virtual account, and SPREE even clicks 'I've sent the money' hands-free. The merchant gets ordinary Naira without ever knowing crypto was involved."*

### `1:55 – 2:20` · CoinGecko Intelligence & Safety
- **Visual:** Open the **SPREE** popup → click **`Activity`** tab → show the settled receipt (`Paid`) → click **`SOL value →`** to display the live CoinGecko **"SOL Then vs Now"** comparison → briefly highlight the crisp **`Data provided by CoinGecko`** badge.
- **Voiceover:**
  > *"Every live quote, deposit valuation, DEX pool health check, and 'SOL Then vs Now' receipt insight is powered by the CoinGecko Pro API — backed by an atomic double-entry ledger that auto-refunds 100% of your balance if any bank transfer ever fails."*

### `2:20 – 2:30` · Closing Punchline
- **Visual:** End frame showing the Folded Note mark + **`SPREE`** diagonal wordmark + *"Spend crypto like cash."*
- **Voiceover:**
  > *"We don't have to wait for TradFi to integrate crypto before we can use crypto to shop on their platforms. 25+ Nigerian gateways. Zero merchant integrations. Real Solana Mainnet to real Naira in one tap. This is **SPREE**."*

---

## 4. Judge Q&A Cheat Sheet

| Likely Judge Question | Crisp Answer |
|---|---|
| **How does the merchant receive Naira without integrating SPREE?** | Every Nigerian checkout gateway (Paystack, Flutterwave, Korapay, Squad, Interswitch, etc.) generates a one-time 10-digit NUBAN bank transfer account. SPREE reads it inside the checkout iframe, verifies the merchant account name, settles exact Naira instantly over Nigerian bank rails, and clicks `"I've sent the money"` automatically. |
| **What happens if a bank transfer fails or times out?** | SPREE uses an atomic double-entry ledger (`AVAILABLE → RESERVED → SETTLED / REFUNDED`). If the payout fails or reverses via webhook, 100% of the user's balance is restored automatically so users never lose crypto. |
| **What is the business model?** | A transparent **1% flat top-up fee** (`min $0.10`) when users fund their SPREE balance, and **0% markup at checkout** so spending feels as frictionless as cash. |
| **Why CoinGecko API instead of a basic single price feed?** | CoinGecko Pro powers four distinct features: live multi-asset NGN checkout quotes (`SOL`/`USDC`/`USDT`), our branded Live Rate Board, Solana DEX pool peg/volatility monitoring, and post-purchase `"SOL Then vs Now"` receipt insights. |
| **How do you scale this safely to thousands of users?** | Our immediate post-hackathon roadmap (documented in `PRODUCTION_READINESS.md`) moves SQLite to Postgres, adds Email OTP + JWT sessions, swaps `SOL → USDC` via Jupiter on deposit, and replaces 12s polling with Helius webhooks. |

---

## 5. Hackathon Submission Deliverables Checklist

- [ ] **GitHub Repository:** Clean public repo (confirm `.env` and `apps/api/data/spree.db` are NOT committed — already gitignored).
- [ ] **Demo Video (2–3 mins):** Uploaded to YouTube (Unlisted/Public) or Loom, showing **real Solana Mainnet → real Nigerian checkout confirmation**.
- [ ] **Live Hosted URL:** Deploy `apps/storefront` to Netlify + `apps/api` to Render/Railway so judges can test the hosted playground immediately without installing anything.
- [ ] **Installable Chrome Extension:** Attach `spree-extension-v2.0.1.zip` (built with hosted HTTPS API URL via `npm run pack:cws`) + 3-step install instructions in `README.md`.
- [ ] **3–5 High-Impact Screenshots:**
  1. Branded Electric Lime Sign-Up Hero (`Spend crypto like cash`)
  2. `Add` tab with scannable Solana QR barcode + Live Rate Board
  3. Live Nigerian Paystack/Selar checkout with **3D Money-Spray floating pill**
  4. Expanded Hero `₦` Checkout Modal mid-burst + **Order Confirmed**
  5. `Activity` tab with CoinGecko **"SOL Then vs Now"** receipt insight
