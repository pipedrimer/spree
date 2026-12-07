import { buildServer } from './server.js';

async function main() {
  const { app, config, nomba } = await buildServer();
  await app.listen({ port: config.port, host: config.host });
  console.log(
    `[spree-api] listening on http://localhost:${config.port} | nomba=${nomba.providerName} | solana=${config.solanaNetwork} | coingecko=${config.coingeckoApiKey ? config.coingeckoPlan : 'public-demo'}`
  );
}

main().catch((err) => {
  console.error('[spree-api] fatal startup error:', err);
  process.exit(1);
});
