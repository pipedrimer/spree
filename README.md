# Spree — Spend Solana at Any Nigerian Shop, Restaurant, Supermarket, or Online Checkout

> **CoinGecko × Superteam Long Tail Hackathon (Consumer Track)**  
> Sign up with just your **name and email**, fund your **auto-generated Solana deposit wallet** from any exchange or wallet (USDC, USDT, or SOL), and pay **any Nigerian online store (Paystack, Flutterwave, Korapay, Monnify) or everyday shop, restaurant, and supermarket** via instant NIBSS/NIP bank transfer powered by **Nomba** and live **CoinGecko** NGN rates.

---

## Why Spree Works Everywhere in Nigeria

In Nigeria, virtually every online checkout (**Paystack Transfer**, **Flutterwave Transfer**, **Korapay Transfer**, **Monnify**) and everyday offline merchant (**restaurants, supermarkets, pharmacies, POS stands, Instagram/WhatsApp vendors**) accepts ordinary **Nigerian Bank Transfers**.

1. **No Wallet Connection & No Heavy KYC** — Users never have to install Phantom or complete card-issuer KYC just to buy lunch or shop online. Enter **Full Name + Email** → Spree automatically generates a dedicated **Solana deposit wallet** (`@solana/web3.js` `Keypair`, encrypted at rest).
2. **Fund from Anywhere** — Transfer **USDC, USDT, or SOL** to your generated Solana address from Binance, Bybit, Phantom, Backpack, or a friend's wallet. Spree splits deposits transparently: net spending balance into your USD-denominated balance (protecting against Naira FX drift while idle) and explicit platform fee (`0.5%`, min `$0.10`) routed to Spree's treasury wallet.
3. **Instant Bank Transfer Anywhere in Nigeria (Nomba API)** —
   - **Online Stores:** The Manifest V3 Chrome Extension automatically detects **Paystack, Flutterwave, Korapay, and Monnify** bank-transfer modals (reading Bank Name, 10-digit NUBAN account number, and exact `₦` total), verifies the account name via **Nomba Account Lookup**, converts `₦ NGN → USD` live via **CoinGecko**, and dispatches the exact Naira amount via **Nomba `POST /v2/transfers/bank`**.
   - **Shops, Restaurants & Supermarkets:** Open the extension popup → pick any Nigerian bank (GTBank, Access, OPay, Moniepoint, PalmPay, Kuda, Wema, Zenith, etc.) → enter the 10-digit NUBAN & `₦` amount → verify recipient name → send in 1 tap.
4. **Built-In Async Webhook & Auto-Refund Safety** — Funds are reserved atomically while NIP transfers settle (`FUNDS_RESERVED → ACCOUNT_VERIFIED → TRANSFER_PENDING → TRANSFER_SUCCESS`). If a bank transfer fails or Nomba sends a `payout_failed` / `payout_refund` webhook, 100% of the reserved USD balance is automatically restored.

---

## How CoinGecko API is Used

All market data runs server-side in `apps/api/src/services/coingecko.ts` (API keys never touch the browser) using the **CoinGecko Analyst Pro API** (`https://pro-api.coingecko.com/api/v3` with `x-cg-pro-api-key`), in-flight request coalescing, TTL caching, and explicit attribution (`Data provided by CoinGecko`) everywhere data is displayed:

| Consumer Feature | CoinGecko Endpoint | What It Powers |
| --- | --- | --- |
| **Live `₦ NGN → USD/Crypto` Checkout Engine** | `GET /simple/price` | Converts exact Nigerian Naira transfer amounts (`₦`) into live USD spending balance and SOL/USDC/USDT equivalents, showing FX savings vs traditional cross-border spreads. |
| **Pre-Funding Peg & Volatility Guard** | `GET /onchain/networks/solana/tokens/{address}/pools` + `GET /simple/price` | Checks live Solana DEX pool liquidity (`reserve_in_usd`), USDC/USDT peg deviation, and SOL's 24h move in `₦ NGN` so shoppers know the best asset to deposit. |
| **Deposit Wallet Valuation Scanner** | `GET /onchain/wallets/{address}/balances?networks=solana` | Values holdings in the user's Solana deposit wallet directly in `₦ NGN` (with Solana Devnet RPC fallback for newly generated Devnet wallets). |
| **Receipt "Then vs Now" & 7-Day SOL Trend** | `GET /coins/solana/market_chart?vs_currency=usd&days=7` + `GET /simple/price` | Snapshots the CoinGecko SOL/USD & NGN/USD rates on every Nigerian bank transfer so users can inspect what their purchase cost in SOL then vs today, plus a 7-day SOL sparkline. |

---

## How Solana is Used

- **Per-User Generated Solana Deposit Wallets (`apps/api/src/services/solana.ts`)**: On signup (`POST /api/auth/signup`), Spree generates a real `@solana/web3.js` `Keypair` and stores its secret encrypted with AES-256-GCM. Shoppers see their unique Base58 Solana address with a Solana Explorer link — zero browser wallet extension required.
- **Atomic Onchain Dual-Transfer Sweep**: When real crypto arrives in a user's generated Solana deposit wallet on Devnet, `POST /api/funding/claim` sweeps it in **one atomic Solana transaction** containing two instructions:
  1. `netFunding` (native SOL via `SystemProgram.transfer` or SPL USDC/USDT via `@solana/spl-token`) → **Spree Liquidity Vault**
  2. `platformFee` → **Spree Business Treasury Wallet**
- **Replay Protection**: `funding_transactions.deposit_signature` is `UNIQUE` so deposits can never be double-credited.
- **Judge Demo Mode**: Judges can also click **"Instant Devnet Demo"** to test the complete fee-split, Nomba lookup, NIP transfer, and webhook refund pipeline in under 60 seconds without needing Devnet SOL first.

---

## Payout Rail Integrations (`PAJ Cash` + `Nomba` + Local Simulator)

Spree supports pluggable Nigerian NGN payout adapters (`PAYOUT_PROVIDER=auto | paj | nomba | simulator`):

### 1. PAJ Cash (`apps/api/src/services/paj.ts` — Solana-native, No CAC Required)
- Uses `paj_ramp` with a **Single Operator Email OTP Session** stored in SQLite (`POST /api/paj/initiate-otp` → `POST /api/paj/verify-otp`) so shoppers never see an OTP.
- Live Nigerian bank list (`getBanks`), live NUBAN verification (`resolveBankAccount`), exact NGN `createOfframpOrder({ fiatAmount, currency: NGN, chain: SOLANA })`, automatic hot-wallet USDC fulfillment (`SPREE_HOT_WALLET_SECRET`), and webhook reconciliation (`POST /api/webhooks/paj`).

### 2. Nomba Bank Transfer API (`apps/api/src/services/nomba.ts`)

Implements Nomba's official 3-step transfer & webhook architecture (`https://developer.nomba.com`):
1. **OAuth 2.0 Token Issue:** `POST /v1/auth/token/issue` (`client_credentials` + `accountId` header)
2. **Nigerian Bank Directory:** `GET /v1/transfers/banks` (Paystack-Titan, Wema, Providus, GTBank, Access, OPay, Moniepoint, PalmPay, Kuda, Zenith, UBA, etc.)
3. **Mandatory Account Name Lookup:** `POST /v1/transfers/bank/lookup` before every transfer
4. **Outbound NIP Payout:** `POST /v2/transfers/bank` (exact `₦ NGN` amount, user's full name as `senderName`)
5. **Async Payout Webhooks:** `POST /api/webhooks/nomba` handling `payout_success`, `payout_failed`, and `payout_refund`

When `NOMBA_CLIENT_ID` / `NOMBA_CLIENT_SECRET` / `NOMBA_ACCOUNT_ID` are left blank, Spree automatically runs a zero-config **Local Nomba Simulator** that mirrors Nomba's official sandbox test accounts (`0000000201` → `TRANSFER_SUCCESS`, `0000000202` → `TRANSFER_REFUNDED`, `0000000203` → `TRANSFER_PENDING` awaiting webhook).

### Transfer & Auto-Refund State Machine

```text
CREATED -> FUNDS_RESERVED -> ACCOUNT_VERIFIED -> Nomba POST /v2/transfers/bank
                                                       |
                  +------------------------------------+------------------------------------+
                  | (Immediate SUCCESS)                | (201 PENDING_BILLING)              | (Immediate FAILED / REFUND)
                  v                                    v                                    v
          TRANSFER_SUCCESS                     TRANSFER_PENDING                      FUNDS_RELEASED
                                              (Funds stay RESERVED)              (100% USD restored)
                                                       |
                               +-----------------------+-----------------------+
                               | (payout_success)                              | (payout_failed / payout_refund)
                               v                                               v
                       TRANSFER_SUCCESS                            TRANSFER_REFUNDED / FUNDS_RELEASED
                                                                          (100% USD restored)
```

---

## Quick Start (Run End-to-End in 2 Minutes)

### Prerequisites
- **Node.js 22+** (`node -v`)

### 1. Install & Configure Environment
```bash
npm install
cp .env.example .env
```
Add your **CoinGecko Analyst API key** to `.env`:
```env
COINGECKO_API_KEY=CG-xxxxxxxxxxxxxxxx
COINGECKO_API_PLAN=pro
```
*(Optional: add `NOMBA_CLIENT_ID`, `NOMBA_CLIENT_SECRET`, and `NOMBA_ACCOUNT_ID` to hit live Nomba Sandbox `https://sandbox.nomba.com`. Leave them blank to run immediately with the built-in Local Nomba Simulator.)*

### 2. Start API & Nigeria Interactive Demo Hub
```bash
npm run build -w @spree/shared
npm run dev
```
- **API:** `http://localhost:4000/api/health`
- **Nigeria Demo Hub (Paystack / Flutterwave / Korapay + Restaurants, Supermarkets & Shops):** `http://localhost:5173`

### 3. Load the Chrome Extension (Manifest V3)
```bash
npm run build:extension
```
1. Open Chrome → `chrome://extensions`
2. Enable **Developer mode** → click **Load unpacked** → select `apps/extension/dist`
3. Open `http://localhost:5173` (or a Paystack / Flutterwave / Korapay checkout) — Spree detects the bank transfer modal automatically, or open the extension popup to pay **any Nigerian shop, restaurant, or supermarket** by bank transfer.

### 4. Run Automated Tests
```bash
npm test
```

---

## Attribution

Market prices, live `NGN/USD` rates, Solana DEX pool liquidity, wallet balances, and historical charts are **Data provided by [CoinGecko](https://www.coingecko.com/en/api)**.
