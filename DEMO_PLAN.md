# SPREE: Hackathon Demo & Pitch Plan

> **Target Event:** CoinGecko × Superteam Long Tail Hackathon (Consumer Track)  
> **Deadline:** December 15, 2026  
> **Live Website & Walkthrough:** `https://spendingspree.xyz` (`/demo` & `/privacy`)  
> **Live Chrome Web Store:** `https://chromewebstore.google.com/detail/spree/oepgblndfcmcjjapgfepgcgmfbbjnjjj`  
> **Core Thesis (Key Pitch Line):** *"We don't have to wait for TradFi to integrate crypto before we can use crypto to shop on their platforms."*  
> **Core Tagline:** *Shop your favorite Nigerian platforms with crypto: any online checkout, instant crypto payment, zero wallet popups.*

---

## 1. Why Judges Will Love SPREE (Scoring Alignment)

| Judging Pillar | How SPREE Wins |
|---|---|
| **Real Consumer Utility** | Solves a massive daily pain in Nigeria: spending Solana crypto (`USDC` / `USDT` / `SOL`) on **any** Nigerian online store without P2P chats, frozen bank accounts, or waiting for merchants to integrate crypto. |
| **Zero-Friction UX** | No Phantom/Solflare wallet connect popups, no seed phrases, no manual "Claim Deposit" buttons, and no copying account numbers. Email-first 6-digit OTP -> permanent Solana QR deposit -> 1-tap checkout -> auto-clicks `"I've sent the money"` hands-free. |
| **Deep CoinGecko API Integration (4 Features)** | 1. Live `₦ NGN ↔ USD/SOL/USDC/USDT` checkout quotes<br>2. Branded Live Rate Board (`USDC`, `USDT`, `SOL`) with NGN/USDC balance switcher<br>3. Solana DEX Pool Peg & Volatility Health Guard<br>4. Receipt **"SOL Then vs Now"** comparison + 7-day sparkline: with crisp `Data provided by CoinGecko` attribution throughout. |
| **Real Mainnet + Real Naira Proof** | Not a devnet prototype: live on the **Chrome Web Store**, running on **Solana Mainnet** with Helius Enhanced Webhooks (~2s deposit detection), **Neon Postgres**, **Resend** branded email receipts, and real Naira settlement across **52+ Nigerian gateway & store domains** (Paystack, Korapay, Nomba, Monnify, Squad, Flutterwave, Jumia, Jiji, Konga, Chowdeck, Bumpa, Selar). |
| **Distinctive Brand & Craft** | Editorial Electric Lime & Obsidian identity, custom Folded Note logo, diagonal-split `SPREE` wordmark, and signature **3D flying banknotes** floating checkout pill & celebration burst. |

---

## 2. Pre-Demo Preparation Checklist (30 Mins Before Recording / Live Pitch)

### Technical Checks
- [ ] **Live Backend Healthy:** Check `https://spree-api-production.up.railway.app/api/health` returns `200` with:
  `db=postgres | auth=neon-better-auth | helius=webhook | nomba=paj-production | solana=mainnet-beta | coingecko=pro`
- [ ] **Hot Wallet Funded:** Confirm the production hot wallet has:
  - Enough `SOL` for sweeping gas fees
  - Enough Mainnet `USDC` buffer for your live Naira checkout test (e.g. `₦500–₦2,500` test order)
- [ ] **Chrome Extension Ready:** Confirm **SPREE** is installed from the Chrome Web Store (or loaded from `v2.0.2` via `chrome://extensions`) and pinned to the Chrome toolbar.
- [ ] **Two Browser Profiles Ready (Optional Pro Move):**
  - **Profile A (Fresh Sign-In):** Signed out so you can show the email-first 6-digit OTP sign-in and 5-step onboarding cleanly.
  - **Profile B (Pre-Funded Live Account):** Already funded with e.g. `₦5,000+` so you don't wait for exchange withdrawal confirmations during a live stage pitch.
- [ ] **Live Test Tabs Pre-Opened:**
  1. **Tab 1:** A **real live Nigerian checkout** (e.g. **Korapay**, **Paystack**, **Nomba**, or **Selar**) paused right on **"Pay with Bank Transfer"**.
  2. **Tab 2:** `https://spendingspree.xyz/demo` (the 25-second 5-scene motion walkthrough) as an instant visual overview.
- [ ] **Clean Recording Setup:**
  - Hide browser bookmarks bar (`Ctrl+Shift+B`), close unrelated tabs, enable Do Not Disturb, record at **1080p 60fps** so the **3D money-spray animation** looks silky smooth.

---

## 3. Shot-by-Shot Demo Video Script (2 Mins 30 Secs Ideal)

### `0:00 – 0:20` · The Hook (Problem Statement)
- **Visual:** Show `https://spendingspree.xyz` and switch to a real Nigerian online checkout (Korapay / Paystack / Nomba) asking for a Naira bank transfer.
- **Voiceover:**
  > *"Millions of Nigerians earn, save, and trade in Solana crypto: yet try buying anything online in Nigeria today and almost no store accepts SOL or USDC. **We don't have to wait for TradFi to integrate crypto before we can use crypto to shop on their platforms.** We built **SPREE** so you can spend crypto on Nigerian sites that already exist: right now, live on the Chrome Web Store."*

### `0:20 – 0:50` · Branded Passwordless Onboarding + Solana QR Deposit
- **Visual:** Click the pinned **SPREE** Folded Note icon in Chrome.
  - Enter Email -> click **Continue with Email** -> enter 6-digit code from branded `auth@spendingspree.xyz` email -> glide through (or skip) the 5-step onboarding.
  - Open the **`Add`** tab: show the **scannable Solana QR barcode**, click to copy the permanent Solana address, and toggle **NGN / USDC** on the instant-cached balance card.
- **Voiceover:**
  > *"No Phantom popups. No seed phrases. Sign in with a 6-digit email code and SPREE gives you a permanent Solana deposit address. Returning users just enter their email and code. Send USDC, USDT, or SOL from any wallet or exchange: Helius Mainnet webhooks detect it in seconds, sponsor the gas, and credit your SPREE balance automatically."*

### `0:50 – 1:10` · Live Auto-Credit + Email Receipt
- **Visual:** Show a real `USDC` deposit on Solana Mainnet updating the SPREE balance live in Naira (`₦...`) with **zero "Claim" button clicked**, alongside the branded Deposit Receipt email.
- **Voiceover:**
  > *"No manual claiming. Your balance updates automatically at live CoinGecko rates, and SPREE emails you a full deposit receipt right away."*

### `1:10 – 1:55` · The Magic Moment: Real Nigerian Site Checkout + 3D Money Spray
- **Visual:** Switch to the **real Nigerian merchant checkout** (Korapay / Paystack / Nomba / Selar) -> click **"Pay with Bank Transfer"**.
  - Immediately, the bottom-right **`PAY WITH SPREE`** pill with **3D flying banknotes** appears (running in Chrome's Top Layer so secured checkout modals never block clicks).
  - Click the pill to open the Obsidian + Lime checkout drawer showing the **verified merchant account name**, **exact `₦` merchant total**, and **transparent 1% transaction fee on top**.
  - Click **`Pay ₦X ->`** -> **14-bill 3D money-spray burst fires across the modal.**
  - Seconds later -> **`Paid! Order confirmed.`** -> SPREE **auto-clicks `"I've sent the money"` hands-free** -> the merchant checkout flips to **Payment Successful / Order Confirmed**, and a Payment Receipt email arrives.
- **Voiceover:**
  > *"Now watch what happens on a live Nigerian checkout. Pick Bank Transfer on Korapay, Nomba, Paystack, Monnify, or Squad and SPREE pops right up. One click to pay... exact Naira lands in the merchant's virtual account, SPREE clicks 'I've sent the money' hands-free, and a payment receipt hits your inbox. The merchant receives ordinary Naira without ever knowing crypto was involved."*

### `1:55 – 2:20` · CoinGecko Intelligence & Refund Safety
- **Visual:** Open the **SPREE** popup -> click **`Activity`** tab -> show the chronological newest-first timeline with local timestamps -> click **`SOL value ->`** to display the live CoinGecko **"SOL Then vs Now"** insight -> highlight the **`Data provided by CoinGecko`** badge.
- **Voiceover:**
  > *"Every live quote, deposit valuation, DEX pool check, and 'SOL Then vs Now' receipt insight is powered by CoinGecko Pro. Behind the scenes, an atomic double-entry Postgres ledger guarantees 100% automatic refunds and email confirmation if a bank transfer ever fails."*

### `2:20 – 2:30` · Closing Punchline
- **Visual:** End frame on `https://spendingspree.xyz` showing the Folded Note mark + **`SPREE`** diagonal wordmark + live Chrome Web Store listing.
- **Voiceover:**
  > *"We don't have to wait for TradFi to integrate crypto before we can use crypto to shop on their platforms. Live on Solana Mainnet and the Chrome Web Store today. This is **SPREE**."*

---

## 4. Judge Q&A Cheat Sheet

| Likely Judge Question | Crisp Answer |
|---|---|
| **How does the merchant receive Naira without integrating SPREE?** | Nigerian checkout gateways (Paystack, Korapay, Nomba, Flutterwave, Monnify, Squad, etc.) generate a one-time 10-digit NUBAN bank transfer account. SPREE detects it in the page or iframe, verifies the merchant account name, settles exact Naira over Nigerian bank rails, and clicks `"I've sent the money"` automatically. |
| **What happens if a bank transfer fails or times out?** | SPREE uses an atomic double-entry Postgres ledger (`AVAILABLE -> RESERVED -> SETTLED / REFUNDED`) with `FOR UPDATE` row locking and verified webhooks. If a payout fails or reverses, 100% of the debited USD (including the 1% fee) is restored automatically and a Refund Receipt is emailed to the user. |
| **What is the business model?** | A transparent **1% deposit fee** deducted from incoming Solana deposits, plus a **1% transaction fee added on top** at checkout so merchants always receive 100% of the exact Naira amount due. |
| **Why CoinGecko API instead of a basic single price feed?** | CoinGecko Pro powers four distinct features: live multi-asset NGN checkout quotes (`SOL`/`USDC`/`USDT`), our branded Live Rate Board, Solana DEX pool peg/volatility monitoring, and post-purchase `"SOL Then vs Now"` receipt insights. |
| **Is this live in production or still local?** | It is already live in production: published on the **Chrome Web Store**, hosted on **Netlify** (`spendingspree.xyz`) + **Railway**, backed by **Neon Postgres**, **Neon Better Auth**, **Helius Mainnet Webhooks**, **Resend** transactional emails, and **PAJ Cash Production**. |

---

## 5. Submission Deliverables Checklist

- [x] **Public Landing Page & Walkthrough:** Live at `https://spendingspree.xyz` and `https://spendingspree.xyz/demo`
- [x] **Live Privacy Policy:** Live at `https://spendingspree.xyz/privacy`
- [x] **Published Chrome Web Store Extension:** Live at `https://chromewebstore.google.com/detail/spree/oepgblndfcmcjjapgfepgcgmfbbjnjjj` (`spree-chrome-webstore-v2.0.2.zip` ready for next store update)
- [x] **Storefront & CWS Visual Assets:** `cws-assets/` (`128x128` icon, three `1280x800` screenshots, `440x280` promo tile, X launch cards)
- [ ] **Demo Video (2–3 mins):** Record live Mainnet checkout following Section 3 and upload to YouTube / Loom.
