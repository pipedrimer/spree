# Spree Chrome Extension — Testing & Chrome Web Store Launch Guide

This guide walks you step by step from **testing the Spree Manifest V3 extension locally** today to **packaging and publishing it on the Chrome Web Store**.

---

## Phase 1: Local Testing (Right Now — 10 Minutes)

### 1. Configure Your Environment Keys
In the repo root (`spree/`):
```powershell
copy .env.example .env
```
Edit `.env` (never commit this file):
- Set `COINGECKO_API_KEY=<your_analyst_key>` and `COINGECKO_API_PLAN=pro`
- *(Optional for real Nomba Sandbox calls)* Add `NOMBA_CLIENT_ID`, `NOMBA_CLIENT_SECRET`, `NOMBA_ACCOUNT_ID`, and `NOMBA_ENV=sandbox`. Leave blank to use the built-in Local Nomba Simulator.

### 2. Start the Backend & Demo Hub
```powershell
npm run dev
```
Confirm both are up:
- API health check: `http://localhost:4000/api/health`
- Demo Hub (Paystack / Flutterwave / Korapay / Shops): `http://localhost:5173`

### 3. Build & Load the Extension in Chrome
```powershell
npm run build:extension
```
1. Open Chrome and go to `chrome://extensions`
2. Turn **Developer mode** ON (top-right toggle)
3. Click **Load unpacked** and select:
   `C:\Users\User\.gemini\antigravity\scratch\spree\apps\extension\dist`
4. Pin **Spree — Pay Any Nigerian Store with Solana** to your Chrome toolbar.

### 4. End-to-End Extension Test Checklist
Run through every flow before touching store packaging:

- [ ] **Popup Signup & Generated Wallet:** Click the Spree icon in Chrome → enter Full Name + Email → verify a real Solana deposit address is generated and copyable.
- [ ] **Deposit & Fee Split:** Open the **Add Crypto** tab → verify the CoinGecko Peg & Volatility Guard renders in `₦ NGN` → click **Demo Devnet Deposit** (or send Devnet SOL/USDC to your generated address and click **Claim Onchain Deposit**) → verify spending power updates in both `₦` and `$`.
- [ ] **Pay Any Shop / Restaurant / Supermarket (Popup):** Open **Pay Bank** → pick a bank (e.g., GTBank / Moniepoint / OPay) → enter `0000000201` → verify Nomba auto-resolves the account name → send `₦15,000` → confirm receipt appears under **Receipts** with a working **Compare SOL cost: Then vs Now** link.
- [ ] **Auto-Detection Overlay (Content Script):** Visit `http://localhost:5173` → confirm the extension badge switches to **`NGN`**, the top banner shows **`Chrome Extension Active`**, and the floating dark **"Pay ₦48,500 with Spree"** pill appears in the bottom-right corner. Click it → verify Nomba name lookup → send the transfer directly from the overlay.
- [ ] **Real Gateway Page Test:** Open a real Nigerian store checkout on Paystack, Flutterwave, or Korapay and switch to **Pay with Bank Transfer** → verify the Spree floating pill detects the temporary 10-digit account, bank name, and exact `₦` total. *(Inspect DevTools Console on the page and the service worker log at `chrome://extensions` → **Inspect views: service worker** if any gateway changes its DOM layout.)*
- [ ] **Failure & Refund Safety:** Test account `0000000202` → confirm the failed transfer automatically restores 100% of your reserved USD balance.

> **Tip while iterating:** After any edit to `apps/extension/src/**`, run `npm run build:extension`, then click the **Reload (↻)** icon on the Spree card in `chrome://extensions` and refresh your test tab.

---

## Phase 2: Pre-Store Production Hardening (Required Before Submitting)

Chrome Web Store reviewers reject extensions that still point to `localhost`, lack icons, or request unnecessarily broad permissions. Complete these items before packaging:

### 1. Deploy the Backend Over HTTPS
- Host `apps/api` on a production HTTPS domain (e.g., `https://api.usespree.ng` via Railway, Render, Fly.io, or VPS).
- Replace local SQLite with **managed PostgreSQL** (e.g., Supabase / Neon / Railway Postgres) so user accounts, encrypted deposit keys, and ledger entries persist safely across deploys.
- Move `DEFAULT_API_URL` in `apps/extension/src/lib/api.ts` and `apps/extension/src/background/index.ts` from `http://localhost:4000` to your live HTTPS API URL.
- Add real user session authentication (e.g., magic-link email OTP or JWT stored in `chrome.storage.local`) so `userId` cannot be guessed or spoofed by another client.

### 2. Add Required Extension Icons
Chrome Web Store requires PNG icons referenced in `apps/extension/public/manifest.json`:
- `public/icons/icon16.png` (16×16)
- `public/icons/icon48.png` (48×48)
- `public/icons/icon128.png` (128×128)

Add to `manifest.json`:
```json
"icons": {
  "16": "icons/icon16.png",
  "48": "icons/icon48.png",
  "128": "icons/icon128.png"
}
```

### 3. Tighten `manifest.json` Permissions (Critical for Fast Approval!)
Broad `"https://*/*"` host permissions trigger manual review delays or rejection. Before submitting to the Chrome Web Store, narrow `host_permissions` and `content_scripts.matches` to **only** the domains Spree actually needs:
```json
"host_permissions": [
  "https://api.usespree.ng/*"
],
"content_scripts": [
  {
    "matches": [
      "https://*.paystack.com/*",
      "https://*.flutterwave.com/*",
      "https://*.korapay.com/*",
      "https://*.monnify.com/*",
      "https://*.bumpa.shop/*"
    ],
    "js": ["content.js"],
    "run_at": "document_idle"
  }
]
```
Also remove `http://localhost:4000/*` and `http://localhost:5173/*` from production `manifest.json`.

### 4. Production Financial & Compliance Readiness (Nomba + Solana Mainnet)
- Complete Nomba business KYB & switch `NOMBA_ENV=live` with your live Nomba API credentials and webhook URL (`https://api.usespree.ng/api/webhooks/nomba`) + HMAC signature verification.
- Switch `SOLANA_NETWORK=mainnet-beta` with a dedicated RPC provider (Helius / QuickNode / Triton) and move deposit wallet key management to a hardware KMS / MPC provider (e.g., AWS KMS, Turnkey, or Privy) rather than local symmetric encryption.
- Enforce per-transaction & daily NGN transfer caps with progressive BVN/NIN upgrade tiers for high-volume users to stay aligned with Nigerian AML requirements.

---

## Phase 3: Packaging & Publishing to the Chrome Web Store

### 1. Create a Chrome Web Store Developer Account
1. Visit the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole).
2. Pay the one-time **$5 USD** developer registration fee and enable **2-Step Verification** on your Google account.

### 2. Build & Zip the Production Extension
```powershell
npm run build:extension
Compress-Archive -Path "C:\Users\User\.gemini\antigravity\scratch\spree\apps\extension\dist\*" -DestinationPath "C:\Users\User\.gemini\antigravity\scratch\spree\spree-extension-v2.0.0.zip" -Force
```
> **Important:** Zip the **contents** of `dist/` (so `manifest.json` is at the root of the `.zip`, not inside a nested `dist/` folder).

### 3. Prepare Store Listing Assets
Have these ready before filling out the dashboard:
- **Store Icon:** 128×128 PNG (clean mark, light padding)
- **Screenshots (1280×800 PNG, 3–5 images):**
  1. Paystack / Flutterwave checkout auto-detected with Spree floating overlay
  2. Popup **Pay Bank** tab verifying a Nigerian shop/restaurant via Nomba
  3. Popup **Add Crypto** tab showing generated Solana deposit wallet + CoinGecko Peg Guard
  4. **Receipts** tab showing Nomba NIP confirmation & CoinGecko "Then vs Now" insight
- **Small Promo Tile:** 440×280 PNG
- **Public Privacy Policy URL:** Required because Spree handles user Name, Email, and financial transaction data (host at e.g. `https://usespree.ng/privacy`).

### 4. Complete Privacy & Permission Justifications (Dashboard → Privacy Practices)
Fill these out clearly to pass automated & human review on the first try:
- **Single Purpose Description:**
  > *"Enables shoppers to pay Nigerian online bank-transfer checkouts (Paystack, Flutterwave, Korapay, Monnify) and Nigerian merchant bank accounts using a Solana-funded spending balance with live CoinGecko NGN conversion."*
- **Permission Justifications:**
  - `storage`: Stores the user's Spree session ID and preferences locally in Chrome.
  - `activeTab`: Allows the user to interact with detected Nigerian bank-transfer checkout details on the active tab.
  - `host_permissions` (`https://api.usespree.ng/*`): Communicates with Spree's backend API to fetch live CoinGecko NGN quotes, verify Nigerian NUBAN account names via Nomba, and dispatch bank transfers.
- **Data Usage Disclosures:** Declare **Personally identifiable information** (Name, Email) and **Financial and payment information** (Transfer history/amounts), and certify that data is not sold to third parties.

### 5. Submit for Review (Staged Rollout Recommended)
1. Click **New Item** → upload `spree-extension-v2.0.0.zip`.
2. Provide a **Reviewer Test Account / Instructions** in the submission notes (include demo email + note that sandbox test account `0000000201` completes without moving real money) — this dramatically speeds up financial extension reviews!
3. Choose **Visibility → Unlisted** first (to test the live Chrome Web Store install link with beta testers & hackathon judges), then switch to **Public** once verified.
4. Typical review time for a new finance/payments extension: **1–5 business days**.

---

## Quick Troubleshooting for Chrome Web Store Rejections
| Common Rejection Reason | How to Prevent / Fix It |
| --- | --- |
| **"Excessive permissions (`https://*/*`)"** | Scope `host_permissions` to your API domain and `content_scripts.matches` to specific Nigerian payment gateways only. |
| **"Remote hosted code"** | Never load external `<script>` tags or `eval()`; Vite already bundles all JS locally into `dist/`. |
| **"Missing Privacy Policy"** | Publish a live HTTPS privacy policy covering Name, Email, Solana deposit address, and Nomba transfer logs. |
| **"Reviewer couldn't test flow"** | Include step-by-step test instructions + a sandbox test account in the Developer Dashboard reviewer notes. |
