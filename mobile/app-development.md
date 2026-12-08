# SPREE Mobile App Development Plan

## 1. Product Goal & Rules
- **Same simple flow as the Chrome Extension:** Sign in with a 6-digit email code -> 5-step onboarding -> Header + Balance Card (`NGN | USDC` toggle, live CoinGecko + ₦80 rate, zero `₦0` flash) -> 3 tabs (**Shop**, **Add**, **Activity**).
- **Strictly merchant checkout only (zero manual account pasting):** Users never paste arbitrary bank account numbers. Payments only trigger when SPREE detects a real bank-transfer checkout screen inside the built-in **Shop Browser**.
- **Isolated from web/backend builds:** Everything lives inside `mobile/` with its own `package.json` and `node_modules`. Root workspaces (`packages/*`, `apps/*`), Railway `Dockerfile`, Netlify `netlify.toml`, and the Chrome Web Store package remain untouched.
- **Same live backend & account:** Connects directly to `https://spree-api-production.up.railway.app` so users share one login, one balance, one permanent Solana deposit address, and one Activity feed across PC and mobile.

---

## 2. Already Completed in `mobile/`
The standalone Expo TypeScript project is scaffolded and all core screens/services are written:

- **Config & Brand Assets:**
  - `mobile/app.json` (Obsidian `#09090B` dark theme, `com.spendingspree.app`, `spree://` scheme, Face ID permission string, `expo-secure-store` plugin)
  - `mobile/eas.json` (`preview` Android APK + `production` App Bundle profiles)
  - `mobile/assets/` (Branded `1024x1024` Folded Note icons, splash screen, adaptive Android foreground/background/monochrome icons)
- **API, Auth & Instant Cache:**
  - `mobile/src/lib/types.ts` (Account, Funding, Transfer, Quote, Lookup, DetectedCheckout, CachedSnapshot types)
  - `mobile/src/lib/api.ts` (Production API client, `expo-secure-store` auth tokens, 15-minute OTP session persistence across app switching, local cached balance snapshot for instant hydration, auto token refresh)
- **Checkout Detector (WebView Injection):**
  - `mobile/src/lib/checkoutDetector.ts` (Exact 40 Nigerian bank patterns + 25+ gateway detection mirrored from `apps/extension/src/content/index.ts`, plus auto-click confirmation script for *"I've sent the money"* / *"I have paid"*)
- **UI & Built-In Shop Browser:**
  - `mobile/src/components/SpreeBrand.tsx` (Folded Note mark, SPREE wordmark, CoinGecko footer badge)
  - `mobile/src/components/OnboardingSlides.tsx` (Exact 5-step onboarding carousel)
  - `mobile/src/components/ShopBrowserModal.tsx` (Full-screen `WebView` with Back/Forward/URL bar/Reload, persistent store cookies, live SPREE balance pill, auto-sliding native **Pay with SPREE** bottom sheet with 1% fee breakdown, `Min ₦500` & balance guardrails, Face ID/Fingerprint confirmation, and status polling)
  - `mobile/App.tsx` (Passwordless Email OTP login, 5-step onboarding, Balance Card, **Shop** store launcher + URL bar, **Add** Solana QR + copy address, and unified newest-first **Activity** timeline with local timestamps)

---

## 3. Next Steps When Resuming Development

### Phase 1: Finish Dependencies & Local Device Testing
1. Install the Expo-matched native packages inside `mobile/`:
   ```powershell
   cd mobile
   npx expo install react-native-webview expo-secure-store @react-native-async-storage/async-storage expo-clipboard expo-local-authentication expo-haptics react-native-safe-area-context react-native-svg lucide-react-native react-native-qrcode-svg
   ```
2. Run TypeScript verification:
   ```powershell
   npx tsc --noEmit
   ```
3. Launch on a real phone with **Expo Go**:
   ```powershell
   npx expo start
   ```
4. Test end-to-end flows:
   - Sign in with 6-digit email OTP (verify switching to Gmail and returning keeps the 6-digit screen open).
   - Verify instant balance load and NGN/USDC toggle.
   - Open `SPREE Demo` (`https://spendingspree.xyz/demo`) inside the **Shop** tab and confirm the native **Pay with SPREE** bottom sheet slides up automatically.
   - Test live Nigerian gateways (Paystack, Flutterwave, Korapay, Monnify) inside the Shop Browser, including cross-origin checkout iframes on both Android WebView and iOS WKWebView.
   - Verify biometric confirm, auto-click merchant confirmation, and updated chronological Activity feed.

### Phase 2: High-Value Mobile Features
1. **"Open in SPREE" Share Sheet (Android & iOS):** Let users tap *Share -> Open in SPREE* on store links from WhatsApp, Instagram, or X to jump straight into the Shop Browser.
2. **Deposit Push Notifications:** Send a push notification via Expo Notifications when Helius Mainnet sweeps and credits an incoming USDC, USDT, or SOL deposit.
3. **Hardened Shop Browser QA:** Verify persistent login cookies across Jumia, Jiji, Konga, and Chowdeck; handle payment gateway popups (`window.open` / `target="_blank"`) cleanly inside the same WebView.

### Phase 3: Distribution & Launch
1. **Android APK (Fastest, no Mac required):**
   ```powershell
   cd mobile
   npx eas build -p android --profile preview
   ```
   - Host a direct **Download for Android** link on `https://spendingspree.xyz` and submit to **Solana Mobile dApp Store** + **Google Play**.
2. **iOS (TestFlight & App Store):**
   - Enroll in Apple Developer Program (\$99/yr), run `npx eas build -p ios --profile production`, distribute via TestFlight first, then submit to App Store.
3. **Optional iOS Safari Web Extension:**
   - Wrap the existing `apps/extension/dist` bundle with Xcode's `safari-web-extension-converter` so iPhone Safari users also get the floating **Pay with SPREE** button in normal Safari.
