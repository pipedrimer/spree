import { buildServer } from './server.js';
import { BackgroundWatcher } from './services/watcher.js';

async function main() {
  const { app, db, config, nomba, coingecko, ledger, paj, neonAuth } = await buildServer();
  const watcher = new BackgroundWatcher(config, coingecko, ledger, paj);

  app.addHook('onClose', async () => {
    watcher.stop();
  });

  await app.listen({ port: config.port, host: config.host });
  watcher.start(12_000);

  console.log(
    `[spree-api] listening on http://localhost:${config.port} | db=${db.dialect} | auth=${neonAuth.enabled ? 'neon-better-auth' : 'local-dev'} | nomba=${nomba.providerName} | solana=${config.solanaNetwork} | coingecko=${config.coingeckoApiKey ? config.coingeckoPlan : 'public-demo'}`
  );
}

main().catch((err) => {
  console.error('[spree-api] fatal startup error:', err);
  process.exit(1);
});
