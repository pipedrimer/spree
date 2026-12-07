# SPREE: Chrome Web Store Submission Kit

Everything you need to publish **SPREE** on the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole) in ~5 minutes.

---

## 1. Files Ready to Upload

| Dashboard Field | Local File Path | Exact Size |
|---|---|---|
| **Package (.zip)** | `spree-chrome-webstore-v2.0.1.zip` | Manifest V3 (strict permissions) |
| **Store Icon** | `cws-assets/store-icon-128x128.png` | `128 × 128` PNG |
| **Screenshot 1** | `cws-assets/01-instant-checkout.png` | `1280 × 800` PNG |
| **Screenshot 2** | `cws-assets/02-how-it-works.png` | `1280 × 800` PNG |
| **Screenshot 3** | `cws-assets/03-wallet-and-rates.png` | `1280 × 800` PNG |
| **Small Promo Tile** | `cws-assets/promo-small-440x280.png` | `440 × 280` PNG |

---

## 2. Store Listing (Copy & Paste)

- **Title:** `SPREE`
- **Summary (≤ 132 chars):**
  > Spend crypto everywhere you need to. Shop with crypto on your favorite platforms with instant one-tap checkout.
- **Category:** `Shopping`
- **Language:** `English`
- **Homepage URL:** `https://spree-api-production.up.railway.app/privacy` *(or your custom domain once connected)*
- **Support Email:** `dvdstephen1@gmail.com`

### Full Description

```text
Spend crypto everywhere you need to. Shop with crypto on your favorite platforms.

SPREE lets you pay with crypto anywhere you'd usually pay with Naira, including Jumia, Jiji, Konga, Chowdeck, Bumpa, Selar, and any online store or platform powered by Paystack, Flutterwave, Korapay, Monnify, Squad, Interswitch, Remita, OPay, PalmPay, SeerBit, BudPay, and 25+ Nigerian payment gateways. No copy-pasting account numbers and no waiting for TradFi to integrate crypto.

HOW IT WORKS
1. Sign in with your email (passwordless 6-digit code) to get your permanent Solana deposit address.
2. Fund your SPREE balance with USDC, USDT, or SOL on Solana, detected and credited in seconds.
3. Shop on Jumia, Jiji, Konga, Chowdeck, or any store where you normally pay with Naira, go to payment, and choose "Pay with Bank Transfer".
4. SPREE detects the transfer checkout automatically and pops up "Pay with SPREE". Tap once to settle the exact Naira amount and confirm your order.

KEY FEATURES
• Works Everywhere Naira Checkouts Live: Automatically detects bank-transfer checkouts across any website using Paystack, Flutterwave, Korapay, Monnify, Squad, and 25+ Nigerian payment gateways.
• Zero Wallet Popups: One permanent Solana deposit address with a scannable QR code.
• Live Market Rates: Real-time USDC, USDT, and SOL to NGN rates powered by CoinGecko.
• NGN & USDC Balance Switcher: View your available balance in Naira or USDC at any time.
• Transparent Guardrails: Enforces ₦500 minimum transfer and strict balance validation before sending.
• Instant Receipts: Full transaction history inside your extension popup.

Data provided by CoinGecko.
```

---

## 3. Privacy Practices Tab (Copy & Paste)

### Single Purpose Description
```text
SPREE detects Nigerian bank-transfer checkout screens on supported e-commerce and payment gateway pages so users can pay the displayed Naira total in one click from their Solana-funded SPREE spending balance.
```

### Permission Justifications

- **`storage`:**
  ```text
  Stores the signed-in user's SPREE session token, user ID, and onboarding state locally inside chrome.storage.local so the user remains signed in across browser sessions.
  ```

- **`activeTab`:**
  ```text
  Allows the SPREE popup to scan the currently active merchant checkout tab when the user explicitly opens the extension popup or clicks Refresh to detect a bank-transfer checkout.
  ```

- **Host permissions (`https://spree-api-production.up.railway.app/*`):**
  ```text
  Communicates exclusively with SPREE's production HTTPS API to authenticate passwordless email sessions, fetch live crypto-to-NGN conversion quotes, verify destination bank accounts, and submit user-confirmed checkout transfers.
  ```

- **Content scripts (supported Nigerian payment gateway & marketplace domains):**
  ```text
  Runs solely on supported Nigerian payment gateway and marketplace checkout pages (such as Paystack, Flutterwave, Korapay, Monnify, Squad, Jumia, Konga, Chowdeck, Bumpa, and Selar) to read the displayed bank-transfer checkout box (bank name, 10-digit account number, and exact NGN total) and render the optional "Pay with SPREE" checkout button. Never reads passwords, card numbers, or unrelated pages.
  ```

- **Are you using remote code?**
  - Select **`No, I am not using Remote code`**. (All JavaScript is bundled locally inside `dist/assets/popup.js`, `dist/background.js`, and `dist/content.js`.)

### Data Usage Checkboxes
Check **only** these three:
- [x] **Personally identifiable information** *(Name & email address for passwordless sign-in and receipts)*
- [x] **Authentication information** *(Email OTP verification & signed session JWT)*
- [x] **Financial and payment information** *(Solana deposit address, balance, and user-initiated merchant checkout transfers)*

Leave **unchecked**: Health information, Personal communications, Location, Web history, User activity, Website content *(not collected/stored outside active checkout transfer fields)*.

Check all **3 Limited Use certifications** (we do not sell user data, do not use it outside the single purpose, and do not use it for creditworthiness/lending).

### Privacy Policy URL (Live HTTPS)
```text
https://spree-api-production.up.railway.app/privacy
```

---

## 4. Distribution & Submission Steps

1. Open **[Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole)** and sign in with your Google account.
2. If it's your first extension, pay the one-time **\$5 Google developer registration fee** and verify your contact email under **Account**.
3. Click **+ New Item** → upload **`spree-chrome-webstore-v2.0.1.zip`**.
4. Fill **Store listing** (copy/paste Section 2 + upload the icon, 3 screenshots, and promo tile from `cws-assets/`).
5. Fill **Privacy practices** (copy/paste Section 3 + Privacy Policy URL `https://spree-api-production.up.railway.app/privacy`).
6. Under **Distribution**, choose **Public** (or **Unlisted** first if you want a private install link for hackathon judges immediately while public review runs) and select **All regions** (or **Nigeria** + global).
7. Click **Submit for Review**. With strict scoped permissions and zero remote code, typical review time is **24–72 hours**.

---

## 5. Rebuilding Future Releases

Whenever you bump `version` in `apps/extension/public/manifest.json` (e.g., `2.0.2`), run:
```powershell
node apps/extension/scripts/pack-cws-prod.mjs
```
This outputs a clean `spree-chrome-webstore-v<version>.zip` ready for Chrome Web Store upload.
