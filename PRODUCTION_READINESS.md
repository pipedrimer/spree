# SPREE — Production Readiness Assessment & Launch Roadmap

> **Snapshot Date:** December 7, 2026  
> **Overall Status:**  
> - **Hackathon Live Demo / Closed Friends & Family Beta:** **~85% Ready** *(~2–4 hours to cloud deploy)*  
> - **Public Uncapped Production (Real Everyday Users):** **~55% Ready** *(~4–6 days of hardening)*

---

## 1. What Is Already Production-Grade Today

These core pillars are **not mocks** — they are already wired to live production rails and verified end-to-end:

| Pillar | Current Implementation | Status |
|---|---|---|
| **Solana Mainnet Deposit Wallets** | Per-user generated Base58 Solana keypairs encrypted at rest (`AES-256-GCM`) in SQLite | Live on `mainnet-beta` |
| **Automatic Onchain Watcher & Gas Sponsorship** | Polls every 12s for `USDC`, `USDT`, and `SOL` deposits (`>= $0.50`), auto-sweeps to hot wallet (`tx.feePayer = hotWallet`), takes `0.5%` fee (`50 bps`, min `$0.10`), credits Naira spending balance | Live & verified on Mainnet |
| **Real Naira Bank Settlement** | PAJ Cash Production integration with persistent Operator OTP session (0 shopper OTPs, 711+ live Nigerian banks, verified real transfer) | Live & verified on Production |
| **CoinGecko Analyst Pro Intelligence** | Live `NGN ↔ USD/SOL/USDC/USDT` quotes, Solana DEX pool Health Guard, 7d SOL sparkline, "Then vs Now" receipt insights, coalesced caching + attribution | Live on Pro API |
| **Double-Entry Ledger & Guardrails** | Atomic reservation/settlement/auto-refund ledger, idempotency keys, `₦500` minimum transaction, strict max-balance enforcement | Verified (5/5 Vitest passing) |
| **Chrome Extension (MV3)** | Cross-origin iframe detection across **25+ Nigerian payment gateways** (Paystack, Flutterwave, Korapay, Monnify, Squad, Interswitch/Quickteller, Remita, OPay, PalmPay, SeerBit, BudPay, Fincra, Credo, Hydrogen, AlatPay, Selar, Bumpa, etc.) & **40+ virtual banks**, hands-free auto-click `"I've sent the money"`, 3D money-spray pill & modal, scannable Solana QR code | Built & tested locally |

---

## 2. Exact Gaps Before Real Public Production

### P0 — Mandatory Blockers Before Letting Strangers Use SPREE (~2–3 Days)

1. **Real User Authentication (CRITICAL SECURITY BLOCKER)**
   - **Current state:** `/api/auth/signup` accepts `fullName + email` and immediately returns the `userId` with no email ownership check. Anyone who guesses another user's email can log into their balance.
   - **Required fix:** Add **6-digit Email OTP login** (via Resend / Postmark / Brevo) + signed **JWT bearer token** (`Authorization: Bearer ...`) checked on all `/api/account/*`, `/api/transfers/*`, and `/api/funding/*` routes.
   - **Effort:** ~3–4 hours.

2. **Cloud Hosting on HTTPS (Required for Chrome Extension Beyond Localhost)**
   - **Current state:** API runs on `http://localhost:4000`, storefront runs on `http://localhost:5173`.
   - **Required fix:**
     - Deploy `apps/api` via Docker (`apps/api/Dockerfile`) to **Render**, **Railway**, or **Fly.io** (`https://api.getspree.app`).
     - Deploy `apps/storefront` + `/privacy.html` to **Netlify** (`netlify.toml` already configured) or **Vercel**.
     - Build production extension zip with `npm run pack:cws` pointed at the `https://` API URL.
   - **Effort:** ~1–2 hours.

3. **Persistent Database Migration (SQLite → Managed Postgres)**
   - **Current state:** Local SQLite (`apps/api/data/spree.db`) holds user balances, encrypted private keys, and the PAJ operator session. On cloud PaaS containers (Render/Railway), ephemeral disks wipe on redeploy unless attached to a persistent volume or migrated to Postgres.
   - **Required fix:** Move ledger tables to **Supabase Postgres** or **Neon** (with automated daily encrypted backups and connection pooling).
   - **Effort:** ~4–6 hours.

4. **Master Seed & Key Custody Hardening**
   - **Current state:** Random per-user keypairs encrypted with `WALLET_ENCRYPTION_SECRET`. If that single env var is ever lost, generated wallet keys cannot be decrypted.
   - **Required fix:** Upgrade to **BIP39 HD Master Seed** derivation (`m/44'/501'/userIndex'/0'`) as outlined in [FUTURE_UPGRADES.md](./FUTURE_UPGRADES.md), store the master mnemonic offline in hardware/vault backup, and keep `WALLET_ENCRYPTION_SECRET` backed up in a password manager.
   - **Effort:** ~2–3 hours.

5. **Abuse Prevention & Operational Alerts**
   - Add `@fastify/rate-limit` on signup, lookup, and transfer endpoints.
   - Add automated Telegram/Discord/email webhook alerts for:
     - Hot wallet SOL gas dropping below `0.05 SOL`
     - Any failed onchain sweep or PAJ payout
     - PAJ operator session expiry warning (30 days before expiry)
   - **Effort:** ~2–3 hours.

---

### P1 — Scale & Polish for Public Growth (~3–5 Days)

1. **Chrome Web Store Publication**
   - Pay one-time `$5` Chrome Web Store developer registration, upload production zip (`npm run pack:cws`), attach store screenshots & hosted `/privacy.html` (checklist already ready in [CHROME_EXTENSION_LAUNCH.md](./CHROME_EXTENSION_LAUNCH.md)). Review takes **1–3 business days**.
2. **Instant Deposit Webhooks (Helius / QuickNode)**
   - Replace 12-second RPC polling with **Helius Enhanced Webhooks** for ~2-second deposit detection and zero RPC throttling at 1,000+ wallets.
3. **Auto-Swap `SOL → USDC` via Jupiter**
   - Immediately convert deposited volatile `SOL` into `USDC` on sweep so SPREE holds zero directional crypto price risk against Naira obligations.
4. **Daily Spend Limits & Velocity Controls**
   - Per-user daily transfer caps (e.g., `₦200,000/day` starter tier) and duplicate rapid-fire transfer guardrails.

---

### P2 — Post-Launch Legal & Expansion (Weeks 2–6)

1. **Regulatory & Compliance Review (Nigeria)**
   - Consult Nigerian fintech/VASP counsel on transaction thresholds and tiered KYC (`NIN` / `BVN` verification for higher daily spend limits).
2. **Pan-African Checkout Expansion**
   - Add Ghana (`GHS`) and Kenya (`KES` / M-Pesa) checkout detectors & payout rails using the same generated-wallet architecture.

---

## 3. Recommended Execution Sequence

| Phase | Goal | Time Needed |
|---|---|---|
| **Phase 1 (Now → Dec 12)** | Polish & record killer Hackathon Demo (see [DEMO_PLAN.md](./DEMO_PLAN.md)) + deploy live HTTPS demo URL | **1 day** |
| **Phase 2 (Dec 13–15)** | Submit to CoinGecko × Superteam Long Tail Hackathon + onboard 10–20 trusted beta testers | **1–2 days** |
| **Phase 3 (Post-Demo Week 1)** | Add Email OTP + JWT Auth, migrate SQLite → Postgres, add rate limits & alerts, submit to Chrome Web Store | **4–5 days** |
| **Phase 4 (Week 2+)** | Helius Webhooks + Jupiter SOL→USDC auto-swap + HD Master Seed upgrade | **3–4 days** |
