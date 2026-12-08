import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import { AppConfig, loadConfig } from './config.js';
import { openDatabase } from './db.js';
import { CoinGeckoService } from './services/coingecko.js';
import { HeliusWebhookService } from './services/helius.js';
import { createNombaAdapter, LocalNombaSimulatorAdapter, NombaTransferAdapter } from './services/nomba.js';
import { PajCashAdapter } from './services/paj.js';
import { LedgerService } from './services/ledger.js';
import { NeonAuthService } from './services/neonAuth.js';
import { BrandedEmailService } from './services/email.js';
import { BackgroundWatcher } from './services/watcher.js';
import { registerMarketRoutes } from './routes/market.js';
import { registerAccountRoutes } from './routes/account.js';
import { registerFundingRoutes } from './routes/funding.js';
import { registerTransferRoutes } from './routes/transfers.js';

export interface BuildServerOverrides {
  config?: AppConfig;
  coingecko?: CoinGeckoService;
  nomba?: NombaTransferAdapter;
  neonAuth?: NeonAuthService;
  email?: BrandedEmailService;
}

export async function buildServer(overrides: BuildServerOverrides = {}) {
  const config = overrides.config ?? loadConfig();
  const db = await openDatabase({
    databaseUrl: config.databaseUrl,
    sqlitePath: config.sqlitePath,
  });
  const coingecko = overrides.coingecko ?? new CoinGeckoService(config);

  const paj: PajCashAdapter | null = config.pajApiKey ? new PajCashAdapter(db, config) : null;

  let payoutAdapter: NombaTransferAdapter;
  if (overrides.nomba) {
    payoutAdapter = overrides.nomba;
  } else if (config.payoutProvider === 'simulator') {
    payoutAdapter = new LocalNombaSimulatorAdapter();
  } else if (config.payoutProvider === 'paj' && paj) {
    payoutAdapter = paj;
  } else if (config.payoutProvider === 'nomba') {
    payoutAdapter = createNombaAdapter(config);
  } else if (paj) {
    payoutAdapter = paj;
  } else {
    payoutAdapter = createNombaAdapter(config);
  }

  const email = overrides.email ?? new BrandedEmailService(config);
  const ledger = new LedgerService(db, config, payoutAdapter, email);
  const neonAuth = overrides.neonAuth ?? new NeonAuthService(config);
  const helius = new HeliusWebhookService(config);
  const watcher = new BackgroundWatcher(config, coingecko, ledger, paj);

  const app = Fastify({ logger: false });
  await app.register(cors, {
    origin: config.corsOrigin === '*' ? true : config.corsOrigin,
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Spree-Session'],
    exposedHeaders: ['X-Spree-Refreshed-Token'],
  });

  const __serverDir = path.dirname(fileURLToPath(import.meta.url));
  const brandLockupPath = path.resolve(__serverDir, '../assets/spree-email-lockup.png');

  app.get('/brand/spree-email-lockup.png', async (_req, reply) => {
    if (!fs.existsSync(brandLockupPath)) {
      return reply.code(404).send({ error: 'Brand asset not found' });
    }
    const buf = fs.readFileSync(brandLockupPath);
    return reply
      .header('Cache-Control', 'public, max-age=86400')
      .type('image/png')
      .send(buf);
  });

  app.get('/privacy', async (_req, reply) => {
    const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>SPREE | Privacy Policy</title>
    <style>
      body { font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #09090B; color: #E4E4E7; margin: 0; padding: 40px 20px; line-height: 1.65; }
      main { max-width: 720px; margin: 0 auto; background: #111115; border: 1px solid rgba(255,255,255,0.1); border-radius: 24px; padding: 36px 40px; }
      .brand { display: flex; align-items: center; gap: 10px; margin-bottom: 18px; }
      .wordmark { font-weight: 900; font-size: 18px; letter-spacing: 0.08em; color: #FFFFFF; }
      .wordmark span { color: #B8FF57; }
      h1 { margin: 0 0 8px; font-size: 28px; color: #FFFFFF; letter-spacing: -0.02em; }
      h2 { font-size: 16px; margin-top: 28px; color: #B8FF57; }
      p, li { font-size: 14px; color: #A1A1AA; }
      strong { color: #F4F4F5; }
      .meta { font-size: 12px; color: #71717A; margin-bottom: 24px; }
      a { color: #B8FF57; }
    </style>
  </head>
  <body>
    <main>
      <div class="brand">
        <svg width="28" height="28" viewBox="12 10 40 44" fill="none" aria-hidden="true">
          <path d="M16 26L38 14L48 26L26 38L16 26Z" fill="#B8FF57" />
          <path d="M16 38L38 26L48 38L26 50L16 38Z" fill="#FFFFFF" />
        </svg>
        <div class="wordmark"><span>SP</span>REE</div>
      </div>
      <h1>SPREE Privacy Policy</h1>
      <div class="meta">Last updated: December 2026 · SPREE Chrome Extension &amp; API</div>

      <p>
        SPREE lets shoppers pay Nigerian online merchant bank-transfer checkouts (such as Paystack,
        Flutterwave, Korapay, Monnify, Squad, and supported stores) using a Solana-funded balance.
        This Privacy Policy describes what data SPREE collects, why it is collected, and how it is protected.
      </p>

      <h2>1. Information We Collect</h2>
      <ul>
        <li><strong>Account Information:</strong> Your full name and email address used for passwordless 6-digit email verification, transaction receipts, and sender reference on merchant payouts.</li>
        <li><strong>Wallet &amp; Transaction Records:</strong> Your SPREE-generated Solana deposit address, incoming crypto deposits (USDC, USDT, SOL), and outbound Nigerian Naira (NGN) checkout payment records (merchant name, destination bank, 10-digit virtual account number, amount, and settlement reference).</li>
        <li><strong>Active Checkout Page Context:</strong> On supported merchant checkout pages, SPREE reads only the displayed bank-transfer checkout box (bank name, 10-digit account number, and exact NGN total) to show a live conversion quote and submit your transfer only when you explicitly click <strong>Pay Now</strong>.</li>
      </ul>

      <h2>2. How We Use Information</h2>
      <ul>
        <li>Authenticate your session via passwordless 6-digit email verification codes and signed JWT tokens.</li>
        <li>Detect incoming Solana deposits to your dedicated deposit address and credit your SPREE spending balance.</li>
        <li>Fetch live crypto-to-NGN conversion rates via the CoinGecko API.</li>
        <li>Verify destination merchant bank accounts and settle instant Naira payouts when you confirm a checkout payment.</li>
      </ul>

      <h2>3. Data Sharing &amp; Limited Use</h2>
      <p>
        SPREE <strong>never sells, rents, or shares</strong> your personal data or browsing history with
        advertisers, data brokers, or unrelated third parties. We transmit only the minimum transaction
        fields required to our licensed NGN settlement rails, public Solana RPC/webhook infrastructure,
        and authentication provider solely to fulfill payments you explicitly initiate.
      </p>

      <h2>4. Storage &amp; Security</h2>
      <p>
        Your extension session token and preferences are stored locally in Chrome's <code>chrome.storage.local</code>.
        All traffic between the extension and the SPREE API is encrypted over HTTPS, and server-side deposit
        wallet keys are encrypted at rest with AES-256-GCM.
      </p>

      <h2>5. Contact &amp; Data Deletion</h2>
      <p>
        To export or permanently delete your account and associated records, email
        <strong>dvdstephen1@gmail.com</strong> with the subject line <em>SPREE Data Deletion Request</em>.
      </p>
    </main>
  </body>
</html>`;
    return reply.type('text/html; charset=utf-8').send(html);
  });

  app.get('/api/health', async () => ({
    status: 'ok',
    service: 'spree-api',
    databaseEngine: db.dialect,
    authProvider: neonAuth.enabled ? 'neon-better-auth' : 'local-dev',
    brandedEmail: email.enabled ? 'resend' : 'neon-default',
    market: 'Nigeria (NGN Bank Transfers via PAJ Cash / Nomba)',
    solanaNetwork: config.solanaNetwork,
    heliusWebhook: helius.status,
    nombaProvider: payoutAdapter.providerName,
    pajOperator: paj ? await paj.getOperatorStatus() : null,
    coingeckoPlan: config.coingeckoApiKey ? config.coingeckoPlan : 'public-demo',
    platformFeeBps: config.platformFeeBps,
    platformMinFeeUsd: config.platformMinFeeUsd,
    fundingVaultAddress: config.fundingVaultAddress,
    treasuryWalletAddress: config.treasuryWalletAddress,
    attribution: {
      text: 'Data provided by CoinGecko',
      url: 'https://www.coingecko.com/en/api',
    },
  }));

  registerMarketRoutes(app, { coingecko, ledger, neonAuth });
  registerAccountRoutes(app, { ledger, neonAuth, helius, email });
  registerFundingRoutes(app, {
    config,
    coingecko,
    ledger,
    neonAuth,
    helius,
    onWebhookDepositAddress: (addr) => watcher.scanDepositAddress(addr),
  });
  registerTransferRoutes(app, { config, coingecko, ledger, nomba: payoutAdapter, paj, neonAuth });

  app.addHook('onClose', async () => {
    watcher.stop();
    await db.close();
  });

  return { app, db, ledger, coingecko, nomba: payoutAdapter, paj, neonAuth, helius, watcher, config };
}
