import { buildServer } from './server.js';

async function main() {
  const { app, db, config, nomba, ledger, neonAuth, helius, watcher } = await buildServer();

  await app.listen({ port: config.port, host: config.host });

  if (helius.enabled) {
    const users = await ledger.listAllUserRows();
    await helius.syncAddresses(users.map((u) => u.deposit_wallet_address));
    // Helius webhooks handle instant ~2s deposits; keep a gentle 60s safety-net sweep & PAJ sync
    watcher.start(60_000);
  } else {
    watcher.start(12_000);
  }

  console.log(
    `[spree-api] listening on ${config.host}:${config.port} | db=${db.dialect} | auth=${neonAuth.enabled ? 'neon-better-auth' : 'local-dev'} | helius=${helius.enabled ? `webhook(${helius.status.watchedAddresses})` : 'polling'} | nomba=${nomba.providerName} | solana=${config.solanaNetwork} | coingecko=${config.coingeckoApiKey ? config.coingeckoPlan : 'public-demo'}`
  );
}

main().catch((err) => {
  console.error('[spree-api] fatal startup error:', err);
  process.exit(1);
});
