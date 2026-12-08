import {
  AssetHealthSignal,
  BankTransferRecord,
  calculateTransactionFee,
  CheckoutQuoteResponse,
  CoinGeckoAttribution,
  ReceiptThenVsNow,
  roundCrypto,
  roundUsd,
  SUPPORTED_FIATS,
  SupportedAsset,
  SupportedFiat,
  WalletScanResponse,
  WalletTokenHolding,
} from '@spree/shared';
import { AppConfig } from '../config.js';
import { fetchDevnetWalletBalances } from './solana.js';

const SOLANA_MAINNET_MINTS: Record<SupportedAsset, string> = {
  USDC: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
  USDT: 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB',
  SOL: 'So11111111111111111111111111111111111111112',
};

const COINGECKO_IDS: Record<SupportedAsset, string> = {
  USDC: 'usd-coin',
  USDT: 'tether',
  SOL: 'solana',
};

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

export interface SimplePriceMap {
  solana: Record<string, number>;
  'usd-coin': Record<string, number>;
  tether: Record<string, number>;
}

export class CoinGeckoService {
  private cache = new Map<string, CacheEntry<unknown>>();
  private inFlight = new Map<string, Promise<unknown>>();
  private readonly baseUrl: string;
  private readonly headers: Record<string, string>;
  private readonly activePlan: 'pro' | 'demo' | 'fallback';

  constructor(private readonly config: AppConfig) {
    if (config.coingeckoApiKey && config.coingeckoPlan === 'pro') {
      this.baseUrl = 'https://pro-api.coingecko.com/api/v3';
      this.headers = {
        accept: 'application/json',
        'x-cg-pro-api-key': config.coingeckoApiKey,
      };
      this.activePlan = 'pro';
    } else if (config.coingeckoApiKey) {
      this.baseUrl = 'https://api.coingecko.com/api/v3';
      this.headers = {
        accept: 'application/json',
        'x-cg-demo-api-key': config.coingeckoApiKey,
      };
      this.activePlan = 'demo';
    } else {
      this.baseUrl = 'https://api.coingecko.com/api/v3';
      this.headers = { accept: 'application/json' };
      this.activePlan = 'demo';
    }
  }

  private getAttribution(planOverride?: 'pro' | 'demo' | 'fallback'): CoinGeckoAttribution {
    return {
      text: 'Data provided by CoinGecko',
      url: 'https://www.coingecko.com/en/api',
      plan: planOverride ?? this.activePlan,
      fetchedAt: new Date().toISOString(),
    };
  }

  private async cached<T>(key: string, ttlMs: number, loader: () => Promise<T>): Promise<T> {
    const existing = this.cache.get(key) as CacheEntry<T> | undefined;
    if (existing && existing.expiresAt > Date.now()) {
      return existing.value;
    }

    const pending = this.inFlight.get(key) as Promise<T> | undefined;
    if (pending) {
      return pending;
    }

    const promise = loader()
      .then((value) => {
        this.cache.set(key, { value, expiresAt: Date.now() + ttlMs });
        return value;
      })
      .catch((err) => {
        if (existing) return existing.value;
        throw err;
      })
      .finally(() => {
        this.inFlight.delete(key);
      });

    this.inFlight.set(key, promise);
    return promise;
  }

  private async requestJson<T>(pathWithQuery: string): Promise<T> {
    const response = await fetch(`${this.baseUrl}${pathWithQuery}`, {
      headers: this.headers,
    });
    if (!response.ok) {
      const body = await response.text().catch(() => '');
      throw new Error(`CoinGecko API ${response.status}: ${body.slice(0, 180)}`);
    }
    return (await response.json()) as T;
  }

  async getSimplePrices(): Promise<{ data: SimplePriceMap; plan: 'pro' | 'demo' | 'fallback' }> {
    return this.cached('simple-prices', 60_000, async () => {
      const vsCurrencies = SUPPORTED_FIATS.map((f) => f.toLowerCase()).join(',');
      const ids = 'solana,usd-coin,tether';
      const data = await this.requestJson<SimplePriceMap>(
        `/simple/price?ids=${ids}&vs_currencies=${vsCurrencies}&include_24hr_change=true`
      );
      return { data, plan: this.activePlan };
    });
  }

  async getAssetUsdPrice(asset: SupportedAsset): Promise<number> {
    const { data } = await this.getSimplePrices();
    const id = COINGECKO_IDS[asset] as keyof SimplePriceMap;
    return Number(data[id]?.usd ?? (asset === 'SOL' ? 180 : 1));
  }

  private getEffectiveNgnPerUsd(data: SimplePriceMap): number {
    const rawUsdcNgn = Number(data['usd-coin']?.ngn ?? 1580);
    const rawUsdcUsd = Number(data['usd-coin']?.usd ?? 1) || 1;
    const rawNgnPerUsd = rawUsdcNgn / rawUsdcUsd;
    const markup = Number.isFinite(this.config.ngnRateMarkup) ? this.config.ngnRateMarkup : 80;
    return roundUsd(rawNgnPerUsd + markup);
  }

  /**
   * Feature 1: Nigerian Naira (NGN) & Multi-Fiat Checkout FX Engine
   * Converts exact Naira checkout total (e.g. Paystack/Flutterwave/Korapay transfer)
   * into live USD spending balance + SOL/USDC/USDT equivalents.
   */
  async getCheckoutQuote(
    fiatAmount: number,
    fiatCurrency: SupportedFiat = 'NGN'
  ): Promise<CheckoutQuoteResponse> {
    const { data, plan } = await this.getSimplePrices();
    const fiatKey = fiatCurrency.toLowerCase();

    const ngnPerUsdRate = this.getEffectiveNgnPerUsd(data);
    const usdcInUsd = Number(data['usd-coin']?.usd ?? 1);
    const usdtInUsd = Number(data.tether?.usd ?? 1);
    const solInUsd = Number(data.solana?.usd ?? 180);

    const usdcInNgn = roundUsd(usdcInUsd * ngnPerUsdRate);
    const usdtInNgn = roundUsd(usdtInUsd * ngnPerUsdRate);
    const solInNgn = roundUsd(solInUsd * ngnPerUsdRate);

    const usdcInFiat =
      fiatCurrency === 'NGN' ? usdcInNgn : Number(data['usd-coin']?.[fiatKey] ?? 1);
    const usdtInFiat =
      fiatCurrency === 'NGN' ? usdtInNgn : Number(data.tether?.[fiatKey] ?? usdcInFiat);
    const solInFiat =
      fiatCurrency === 'NGN' ? solInNgn : Number(data.solana?.[fiatKey] ?? 180);

    const fxRateToUsd = fiatCurrency === 'USD' ? 1 : usdcInUsd / usdcInFiat;
    const usdEquivalent = roundUsd(fiatAmount * fxRateToUsd);
    const ngnAmount =
      fiatCurrency === 'NGN' ? roundUsd(fiatAmount) : roundUsd(usdEquivalent * ngnPerUsdRate);

    const feeBps = this.config.platformFeeBps;
    const usdFee = calculateTransactionFee(usdEquivalent, feeBps);
    const ngnFee = calculateTransactionFee(ngnAmount, feeBps);

    // Traditional cross-border/offramp or bank card FX markup (~3.5% in Nigeria)
    const traditionalCardEstimatedUsd = roundUsd(usdEquivalent * 1.035);
    const estimatedSavingsUsd = roundUsd(
      Math.max(0, traditionalCardEstimatedUsd - usdFee.totalCharge)
    );

    return {
      fiatCurrency,
      fiatAmount: roundUsd(fiatAmount),
      ngnAmount,
      usdEquivalent,
      feeBps,
      feeNgn: ngnFee.feeAmount,
      feeUsd: usdFee.feeAmount,
      totalNgnWithFee: ngnFee.totalCharge,
      totalUsdWithFee: usdFee.totalCharge,
      ngnPerUsdRate,
      fxRateToUsd: roundCrypto(fxRateToUsd, 6),
      traditionalCardEstimatedUsd,
      estimatedSavingsUsd,
      assets: {
        USDC: {
          priceInFiat: roundCrypto(usdcInFiat, 4),
          priceInNgn: roundUsd(usdcInNgn),
          priceInUsd: roundCrypto(usdcInUsd, 4),
          cryptoAmount: roundCrypto(fiatAmount / usdcInFiat, 4),
          change24hPct: roundCrypto(Number(data['usd-coin']?.usd_24h_change ?? 0), 2),
        },
        USDT: {
          priceInFiat: roundCrypto(usdtInFiat, 4),
          priceInNgn: roundUsd(usdtInNgn),
          priceInUsd: roundCrypto(usdtInUsd, 4),
          cryptoAmount: roundCrypto(fiatAmount / usdtInFiat, 4),
          change24hPct: roundCrypto(Number(data.tether?.usd_24h_change ?? 0), 2),
        },
        SOL: {
          priceInFiat: roundCrypto(solInFiat, 4),
          priceInNgn: roundUsd(solInNgn),
          priceInUsd: roundCrypto(solInUsd, 2),
          cryptoAmount: roundCrypto(fiatAmount / solInFiat, 6),
          change24hPct: roundCrypto(Number(data.solana?.usd_24h_change ?? 0), 2),
        },
      },
      attribution: this.getAttribution(plan),
    };
  }

  /**
   * Feature 2: Pre-Funding Peg & Volatility Health Guard
   * Uses CoinGecko Onchain Solana DEX pools + NGN/USD spot prices.
   */
  async getFundingHealthGuard(): Promise<{
    signals: AssetHealthSignal[];
    recommendedAsset: SupportedAsset;
    ngnPerUsdRate: number;
    headline: string;
    attribution: CoinGeckoAttribution;
  }> {
    return this.cached('funding-health-guard', 120_000, async () => {
      const { data: prices, plan } = await this.getSimplePrices();
      const ngnPerUsdRate = this.getEffectiveNgnPerUsd(prices);

      const poolLookups = await Promise.all(
        (['USDC', 'USDT', 'SOL'] as SupportedAsset[]).map(async (asset) => {
          try {
            const mint = SOLANA_MAINNET_MINTS[asset];
            const res = await this.requestJson<{
              data?: Array<{ attributes?: { reserve_in_usd?: string } }>;
            }>(`/onchain/networks/solana/tokens/${mint}/pools?page=1`);
            const liquidity = res.data?.[0]?.attributes?.reserve_in_usd
              ? Number(res.data[0].attributes.reserve_in_usd)
              : null;
            return { asset, liquidity };
          } catch {
            return { asset, liquidity: null };
          }
        })
      );

      const liquidityByAsset = Object.fromEntries(
        poolLookups.map((item) => [item.asset, item.liquidity])
      ) as Record<SupportedAsset, number | null>;

      const signals: AssetHealthSignal[] = (['USDC', 'USDT', 'SOL'] as SupportedAsset[]).map(
        (asset) => {
          const id = COINGECKO_IDS[asset] as keyof SimplePriceMap;
          const priceUsd = Number(prices[id]?.usd ?? (asset === 'SOL' ? 180 : 1));
          const priceNgn = roundUsd(priceUsd * ngnPerUsdRate);
          const change24hPct = roundCrypto(Number(prices[id]?.usd_24h_change ?? 0), 2);
          const liquidity = liquidityByAsset[asset];

          if (asset === 'USDC' || asset === 'USDT') {
            const pegDeviationPct = roundCrypto(Math.abs(priceUsd - 1) * 100, 3);
            const healthyPeg = pegDeviationPct <= 0.35;
            const status: AssetHealthSignal['status'] = healthyPeg ? 'HEALTHY' : 'CAUTION';
            const liqText = liquidity
              ? ` · $${(liquidity / 1_000_000).toFixed(1)}M Solana pool`
              : '';
            return {
              asset,
              priceUsd: roundCrypto(priceUsd, 4),
              priceNgn,
              change24hPct,
              pegDeviationPct,
              topPoolLiquidityUsd: liquidity ? roundUsd(liquidity) : null,
              status,
              summary: healthyPeg
                ? `${asset} peg healthy (₦${priceNgn.toLocaleString()})${liqText}`
                : `${asset} is ${pegDeviationPct}% off $1 peg: consider switching`,
            };
          }

          const absMove = Math.abs(change24hPct);
          const status: AssetHealthSignal['status'] =
            absMove >= 6 ? 'VOLATILE' : absMove >= 3 ? 'CAUTION' : 'HEALTHY';
          const direction = change24hPct >= 0 ? `up +${change24hPct}%` : `down ${change24hPct}%`;
          return {
            asset: 'SOL',
            priceUsd: roundUsd(priceUsd),
            priceNgn,
            change24hPct,
            pegDeviationPct: null,
            topPoolLiquidityUsd: liquidity ? roundUsd(liquidity) : null,
            status,
            summary:
              change24hPct >= 2
                ? `SOL is ${direction} (₦${priceNgn.toLocaleString()}): strong Naira buying power`
                : change24hPct <= -3
                  ? `SOL is ${direction}: fund with USDC to avoid spending on a dip`
                  : `SOL steady at ₦${priceNgn.toLocaleString()} (${direction} 24h)`,
          };
        }
      );

      const usdcSignal = signals.find((s) => s.asset === 'USDC')!;
      const solSignal = signals.find((s) => s.asset === 'SOL')!;
      const recommendedAsset: SupportedAsset = usdcSignal.status === 'HEALTHY' ? 'USDC' : 'USDT';
      const headline = `${usdcSignal.summary}. ${solSignal.summary}.`;

      return {
        signals,
        recommendedAsset,
        ngnPerUsdRate,
        headline,
        attribution: this.getAttribution(plan),
      };
    });
  }

  /**
   * Feature 3: Wallet Spending Power Scanner (valued in ₦ NGN by default)
   */
  async scanWalletSpendingPower(
    walletAddress: string,
    homeCurrency: SupportedFiat = 'NGN'
  ): Promise<WalletScanResponse> {
    const cacheKey = `wallet-scan:${walletAddress}:${homeCurrency}`;
    return this.cached(cacheKey, 45_000, async () => {
      const { data: prices, plan } = await this.getSimplePrices();
      const fiatKey = homeCurrency.toLowerCase();
      const usdToHome =
        homeCurrency === 'USD'
          ? 1
          : homeCurrency === 'NGN'
            ? this.getEffectiveNgnPerUsd(prices)
            : Number(prices['usd-coin']?.[fiatKey] ?? 1580) / Number(prices['usd-coin']?.usd ?? 1);

      let holdings: WalletTokenHolding[] = [];
      let source: WalletScanResponse['source'] = 'coingecko-onchain';

      if (this.activePlan === 'pro') {
        try {
          const res = await this.requestJson<{
            data?: {
              attributes?: {
                balances?: Array<{
                  address: string;
                  token_type: string;
                  name: string;
                  symbol: string;
                  balance: string;
                  price_usd: string | null;
                  value_usd: string | null;
                  h24_price_change_percentage: string | null;
                  total_reserve_in_usd: string | null;
                }>;
              };
            };
          }>(`/onchain/wallets/${walletAddress}/balances?networks=solana`);

          const rawBalances = res.data?.attributes?.balances ?? [];
          holdings = rawBalances
            .map((b) => {
              const balance = Number(b.balance ?? 0);
              const priceUsd = Number(b.price_usd ?? 0);
              const valueUsd = roundUsd(Number(b.value_usd ?? balance * priceUsd));
              const sym = (b.symbol ?? '').toUpperCase();
              return {
                symbol: sym || 'TOKEN',
                name: b.name || sym || 'Solana Token',
                address: b.address,
                tokenType: b.token_type,
                balance: roundCrypto(balance, 6),
                priceUsd: roundCrypto(priceUsd, 6),
                valueUsd,
                valueInHomeFiat: roundUsd(valueUsd * usdToHome),
                change24hPct: b.h24_price_change_percentage
                  ? roundCrypto(Number(b.h24_price_change_percentage), 2)
                  : null,
                liquidityUsd: b.total_reserve_in_usd
                  ? roundUsd(Number(b.total_reserve_in_usd))
                  : null,
                isFundingSupported: sym === 'SOL' || sym === 'USDC' || sym === 'USDT',
              };
            })
            .filter((h) => h.balance > 0)
            .sort((a, b) => b.valueUsd - a.valueUsd);
        } catch {
          // Fall through to Devnet RPC valuation
        }
      }

      if (holdings.length === 0) {
        source = 'solana-devnet-rpc';
        const devnet = await fetchDevnetWalletBalances(this.config, walletAddress);
        const solUsd = Number(prices.solana?.usd ?? 180);
        const usdcUsd = Number(prices['usd-coin']?.usd ?? 1);
        const usdtUsd = Number(prices.tether?.usd ?? 1);

        holdings = [
          {
            symbol: 'SOL',
            name: 'Solana',
            address: SOLANA_MAINNET_MINTS.SOL,
            tokenType: 'native',
            balance: roundCrypto(devnet.sol, 6),
            priceUsd: roundCrypto(solUsd, 4),
            valueUsd: roundUsd(devnet.sol * solUsd),
            valueInHomeFiat: roundUsd(devnet.sol * solUsd * usdToHome),
            change24hPct: roundCrypto(Number(prices.solana?.usd_24h_change ?? 0), 2),
            liquidityUsd: null,
            isFundingSupported: true,
          },
          {
            symbol: 'USDC',
            name: 'USD Coin',
            address: this.config.usdcMint,
            tokenType: 'spl',
            balance: roundCrypto(devnet.usdc, 6),
            priceUsd: roundCrypto(usdcUsd, 4),
            valueUsd: roundUsd(devnet.usdc * usdcUsd),
            valueInHomeFiat: roundUsd(devnet.usdc * usdcUsd * usdToHome),
            change24hPct: roundCrypto(Number(prices['usd-coin']?.usd_24h_change ?? 0), 2),
            liquidityUsd: null,
            isFundingSupported: true,
          },
          {
            symbol: 'USDT',
            name: 'Tether',
            address: this.config.usdtMint,
            tokenType: 'spl',
            balance: roundCrypto(devnet.usdt, 6),
            priceUsd: roundCrypto(usdtUsd, 4),
            valueUsd: roundUsd(devnet.usdt * usdtUsd),
            valueInHomeFiat: roundUsd(devnet.usdt * usdtUsd * usdToHome),
            change24hPct: roundCrypto(Number(prices.tether?.usd_24h_change ?? 0), 2),
            liquidityUsd: null,
            isFundingSupported: true,
          },
        ];
      }

      const totalValueUsd = roundUsd(holdings.reduce((sum, h) => sum + h.valueUsd, 0));
      const spendableSupportedUsd = roundUsd(
        holdings
          .filter((h) => h.isFundingSupported)
          .reduce((sum, h) => sum + h.valueUsd, 0)
      );

      return {
        walletAddress,
        homeCurrency,
        totalValueUsd,
        totalValueHomeFiat: roundUsd(totalValueUsd * usdToHome),
        spendableSupportedUsd,
        holdings,
        source,
        attribution: this.getAttribution(plan),
      };
    });
  }

  /**
   * Feature 4: Receipt Rate Snapshot & "Then vs Now" Historical Cost Tracker
   */
  async getThenVsNowReceipt(transfer: BankTransferRecord): Promise<ReceiptThenVsNow> {
    const { data, plan } = await this.getSimplePrices();
    const solPriceNow = roundUsd(Number(data.solana?.usd ?? transfer.solPriceAtCheckout));
    const valueOfSameSolTodayUsd = roundUsd(transfer.solEquivalentAtCheckout * solPriceNow);
    const differenceUsd = roundUsd(valueOfSameSolTodayUsd - transfer.usdAmount);

    let plainEnglishSummary: string;
    if (Math.abs(differenceUsd) < 0.05) {
      plainEnglishSummary = `SOL is right around where it was when you transferred ₦${transfer.ngnAmount.toLocaleString()} to ${transfer.merchantName}: your $${transfer.usdAmount.toFixed(2)} purchase tracks identically today.`;
    } else if (differenceUsd > 0) {
      plainEnglishSummary = `Had you spent ${transfer.solEquivalentAtCheckout.toFixed(4)} SOL directly for that ₦${transfer.ngnAmount.toLocaleString()} order, that SOL would be worth $${valueOfSameSolTodayUsd.toFixed(2)} today (+$${differenceUsd.toFixed(2)}). Paying from your USD balance protected your SOL upside.`;
    } else {
      plainEnglishSummary = `The ${transfer.solEquivalentAtCheckout.toFixed(4)} SOL equivalent at checkout is worth $${valueOfSameSolTodayUsd.toFixed(2)} today ($${Math.abs(differenceUsd).toFixed(2)} less than when settled).`;
    }

    return {
      transferId: transfer.id,
      merchantName: transfer.merchantName,
      ngnAmount: transfer.ngnAmount,
      usdAtPurchase: transfer.usdAmount,
      solAtPurchase: transfer.solEquivalentAtCheckout,
      solPriceAtPurchase: transfer.solPriceAtCheckout,
      solPriceNow,
      valueOfSameSolTodayUsd,
      differenceUsd,
      plainEnglishSummary,
      attribution: this.getAttribution(plan),
    };
  }

  async getSolSparkline(): Promise<{
    points: Array<{ ts: number; priceUsd: number }>;
    attribution: CoinGeckoAttribution;
  }> {
    return this.cached('sol-sparkline-7d', 300_000, async () => {
      const res = await this.requestJson<{ prices?: Array<[number, number]> }>(
        '/coins/solana/market_chart?vs_currency=usd&days=7'
      );
      const raw = res.prices ?? [];
      const step = Math.max(1, Math.floor(raw.length / 24));
      const points = raw
        .filter((_, idx) => idx % step === 0 || idx === raw.length - 1)
        .map(([ts, price]) => ({ ts, priceUsd: roundUsd(price) }));
      return { points, attribution: this.getAttribution() };
    });
  }
}
