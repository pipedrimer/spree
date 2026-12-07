import Fastify from 'fastify';
import cors from '@fastify/cors';
import { AppConfig, loadConfig } from './config.js';
import { openDatabase } from './db.js';
import { CoinGeckoService } from './services/coingecko.js';
import { createNombaAdapter, LocalNombaSimulatorAdapter, NombaTransferAdapter } from './services/nomba.js';
import { PajCashAdapter } from './services/paj.js';
import { LedgerService } from './services/ledger.js';
import { NeonAuthService } from './services/neonAuth.js';
import { registerMarketRoutes } from './routes/market.js';
import { registerAccountRoutes } from './routes/account.js';
import { registerFundingRoutes } from './routes/funding.js';
import { registerTransferRoutes } from './routes/transfers.js';

export interface BuildServerOverrides {
  config?: AppConfig;
  coingecko?: CoinGeckoService;
  nomba?: NombaTransferAdapter;
  neonAuth?: NeonAuthService;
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

  const ledger = new LedgerService(db, config, payoutAdapter);
  const neonAuth = overrides.neonAuth ?? new NeonAuthService(config);

  const app = Fastify({ logger: false });
  await app.register(cors, {
    origin: config.corsOrigin === '*' ? true : config.corsOrigin,
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Spree-Session'],
    exposedHeaders: ['X-Spree-Refreshed-Token'],
  });

  app.get('/api/health', async () => ({
    status: 'ok',
    service: 'spree-api',
    databaseEngine: db.dialect,
    authProvider: neonAuth.enabled ? 'neon-better-auth' : 'local-dev',
    market: 'Nigeria (NGN Bank Transfers via PAJ Cash / Nomba)',
    solanaNetwork: config.solanaNetwork,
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
  registerAccountRoutes(app, { ledger, neonAuth });
  registerFundingRoutes(app, { config, coingecko, ledger, neonAuth });
  registerTransferRoutes(app, { coingecko, ledger, nomba: payoutAdapter, paj, neonAuth });

  app.addHook('onClose', async () => {
    await db.close();
  });

  return { app, db, ledger, coingecko, nomba: payoutAdapter, paj, neonAuth, config };
}
