import crypto from 'node:crypto';
import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { calculateFundingFee, roundCrypto, roundUsd, SupportedAsset } from '@spree/shared';
import { AppConfig } from '../config.js';
import { CoinGeckoService } from '../services/coingecko.js';
import { HeliusWebhookService } from '../services/helius.js';
import { LedgerService } from '../services/ledger.js';
import { NeonAuthService } from '../services/neonAuth.js';
import { requireAuthenticatedUser } from './account.js';
import {
  fetchDevnetWalletBalances,
  getSolanaAddressExplorerUrl,
  sweepGeneratedWalletSplit,
} from '../services/solana.js';

const assetEnum = z.enum(['USDC', 'USDT', 'SOL']);

export function registerFundingRoutes(
  app: FastifyInstance,
  deps: {
    config: AppConfig;
    coingecko: CoinGeckoService;
    ledger: LedgerService;
    neonAuth: NeonAuthService;
    helius: HeliusWebhookService;
    onWebhookDepositAddress?: (address: string) => Promise<boolean>;
  }
) {
  // Helius Enhanced Webhook Receiver (instant ~2s deposit detection on Solana Mainnet)
  app.post('/api/webhooks/helius', async (req, reply) => {
    if (!deps.helius.verifyAuthHeader(req.headers.authorization)) {
      return reply.code(401).send({ error: 'Invalid Helius webhook authorization header' });
    }

    const events = Array.isArray(req.body) ? req.body : req.body ? [req.body] : [];
    const candidateAddresses = new Set<string>();

    for (const ev of events as Array<{
      nativeTransfers?: Array<{ toUserAccount?: string }>;
      tokenTransfers?: Array<{ toUserAccount?: string }>;
      accountData?: Array<{ account?: string }>;
    }>) {
      for (const nt of ev.nativeTransfers ?? []) {
        if (nt.toUserAccount) candidateAddresses.add(nt.toUserAccount);
      }
      for (const tt of ev.tokenTransfers ?? []) {
        if (tt.toUserAccount) candidateAddresses.add(tt.toUserAccount);
      }
      for (const ad of ev.accountData ?? []) {
        if (ad.account) candidateAddresses.add(ad.account);
      }
    }

    const matched: string[] = [];
    for (const addr of candidateAddresses) {
      const user = await deps.ledger.getUserByDepositAddress(addr);
      if (user) {
        matched.push(addr);
        if (deps.onWebhookDepositAddress) {
          void deps.onWebhookDepositAddress(addr).catch((err) => {
            console.error(
              `[spree-helius] instant sweep error for ${addr}:`,
              err instanceof Error ? err.message : err
            );
          });
        }
      }
    }

    return reply.send({
      received: true,
      eventsCount: events.length,
      matchedWallets: matched.length,
    });
  });
  // Inspect live onchain crypto sitting in the user's generated Solana deposit wallet
  app.get('/api/funding/deposit-check/:userId', async (req, reply) => {
    const params = z.object({ userId: z.string().min(4) }).safeParse(req.params);
    if (!params.success) {
      return reply.code(400).send({ error: 'Invalid userId' });
    }
    const auth = await requireAuthenticatedUser(
      req,
      reply,
      deps.neonAuth,
      deps.ledger,
      params.data.userId
    );
    if (auth === 'DENIED') return;
    const user = await deps.ledger.getUserRow(params.data.userId);
    if (!user) {
      return reply.code(404).send({ error: 'Account not found' });
    }

    const [balances, prices] = await Promise.all([
      fetchDevnetWalletBalances(deps.config, user.deposit_wallet_address),
      deps.coingecko.getSimplePrices(),
    ]);

    const solUsd = Number(prices.data.solana?.usd ?? 180);
    const usdcUsd = Number(prices.data['usd-coin']?.usd ?? 1);
    const usdtUsd = Number(prices.data.tether?.usd ?? 1);
    const ngnPerUsd = Number(prices.data['usd-coin']?.ngn ?? 1580) / usdcUsd;

    const detectedUsd = roundUsd(
      balances.sol * solUsd + balances.usdc * usdcUsd + balances.usdt * usdtUsd
    );

    return reply.send({
      userId: user.id,
      depositWalletAddress: user.deposit_wallet_address,
      solanaNetwork: deps.config.solanaNetwork,
      explorerUrl: getSolanaAddressExplorerUrl(
        deps.config.solanaNetwork,
        user.deposit_wallet_address
      ),
      balances: {
        SOL: roundCrypto(balances.sol, 6),
        USDC: roundCrypto(balances.usdc, 6),
        USDT: roundCrypto(balances.usdt, 6),
      },
      detectedUsd,
      detectedNgn: roundUsd(detectedUsd * ngnPerUsd),
    });
  });

  // Claim a real crypto transfer sent to the user's generated Solana wallet (sweeps onchain with fee split)
  // OR execute a clearly-labeled Devnet Demo Deposit for quick hackathon judge testing
  app.post('/api/funding/claim', async (req, reply) => {
    const schema = z.object({
      userId: z.string().min(4),
      asset: assetEnum,
      netFundingUsd: z.coerce.number().positive().max(10_000),
      depositSignature: z.string().min(10).optional(),
      useDevnetDemo: z.boolean().optional().default(false),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.issues[0]?.message ?? 'Invalid claim payload' });
    }

    const { userId, asset, netFundingUsd, useDevnetDemo } = parsed.data;
    const auth = await requireAuthenticatedUser(req, reply, deps.neonAuth, deps.ledger, userId);
    if (auth === 'DENIED') return;
    const user = await deps.ledger.getUserRow(userId);
    if (!user) {
      return reply.code(404).send({ error: 'Account not found' });
    }

    const assetPriceUsd = await deps.coingecko.getAssetUsdPrice(asset as SupportedAsset);
    const fees = calculateFundingFee(
      netFundingUsd,
      deps.config.platformFeeBps,
      deps.config.platformMinFeeUsd
    );

    let signature: string;
    let explorerUrl: string;
    let isSimulatedDevnetDemo = false;

    if (useDevnetDemo && deps.config.solanaNetwork === 'devnet') {
      signature =
        parsed.data.depositSignature ?? `devnet_demo_${crypto.randomBytes(12).toString('hex')}`;
      explorerUrl = getSolanaAddressExplorerUrl(
        deps.config.solanaNetwork,
        user.deposit_wallet_address
      );
      isSimulatedDevnetDemo = true;
    } else {
      // Sweep real funds deposited into the user's generated Solana wallet onchain
      const balances = await fetchDevnetWalletBalances(deps.config, user.deposit_wallet_address);
      const requiredCrypto = roundCrypto(fees.totalChargeUsd / assetPriceUsd, 6);
      const availableCrypto =
        asset === 'SOL' ? balances.sol : asset === 'USDC' ? balances.usdc : balances.usdt;

      if (availableCrypto < requiredCrypto) {
        return reply.code(400).send({
          error: `Waiting for ${requiredCrypto} ${asset} in your generated Solana wallet (${user.deposit_wallet_address.slice(0, 6)}...${user.deposit_wallet_address.slice(-4)}). Currently detected: ${availableCrypto.toFixed(6)} ${asset}.`,
          depositWalletAddress: user.deposit_wallet_address,
        });
      }

      const swept = await sweepGeneratedWalletSplit(deps.config, {
        encryptedSecretKey: user.deposit_secret_encrypted,
        asset: asset as SupportedAsset,
        netCryptoAmount: roundCrypto(fees.netFundingUsd / assetPriceUsd, 6),
        feeCryptoAmount: roundCrypto(fees.platformFeeUsd / assetPriceUsd, 6),
      });
      signature = swept.signature;
      explorerUrl = swept.explorerUrl;
    }

    const result = await deps.ledger.recordConfirmedDeposit({
      userId,
      asset: asset as SupportedAsset,
      netFundingUsd,
      assetPriceUsd,
      depositSignature: signature,
      explorerUrl,
    });

    return reply.send({
      ...result,
      isSimulatedDevnetDemo,
    });
  });
}
