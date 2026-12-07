import Fastify from 'fastify';
import cors from '@fastify/cors';
import { AppConfig, loadConfig } from './config.js';
import { openDatabase } from './db.js';
import { CoinGeckoService } from './services/coingecko.js';
import { createNombaAdapter, NombaTransferAdapter } from './services/nomba.js';
import { LedgerService } from './services/ledger.js';
import { registerMarketRoutes } from './routes/market.js';
import { registerAccountRoutes } from './routes/account.js';
import { registerFundingRoutes } from './routes/funding.js';
import { registerTransferRoutes } from './routes/transfers.js';

export interface BuildServerOverrides {
  config?: AppConfig;
  coingecko?: CoinGeckoService;
  nomba?: NombaTransferAdapter;
}

export async function buildServer(overrides: BuildServerOverrides = {}) {
  const config = overrides.config ?? loadConfig();
  const db = openDatabase(config.sqlitePath);
  const coingecko = overrides.coingecko ?? new CoinGeckoService(config);
  const nomba = overrides.nomba ?? createNombaAdapter(config);
  const ledger = new LedgerService(db, config, nomba);

  const app = Fastify({ logger: false });
  await app.register(cors, {
    origin: config.corsOrigin === '*' ? true : config.corsOrigin,
    methods: ['GET', 'POST', 'OPTIONS'],
  });

  app.get('/api/health', async () => ({
    status: 'ok',
    service: 'spree-api',
    market: 'Nigeria (NGN Bank Transfers via Nomba)',
    solanaNetwork: config.solanaNetwork,
    nombaProvider: nomba.providerName,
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

  registerMarketRoutes(app, { coingecko, ledger });
  registerAccountRoutes(app, { ledger });
  registerFundingRoutes(app, { config, coingecko, ledger });
  registerTransferRoutes(app, { coingecko, ledger, nomba });

  app.addHook('onClose', async () => {
    db.close();
  });

  return { app, db, ledger, coingecko, nomba, config };
}
