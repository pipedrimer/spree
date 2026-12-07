export type SupportedAsset = 'USDC' | 'USDT' | 'SOL';

export type SupportedFiat =
  | 'NGN'
  | 'USD'
  | 'EUR'
  | 'GBP'
  | 'CAD'
  | 'AUD'
  | 'JPY'
  | 'PHP'
  | 'MYR';

export const MIN_TRANSFER_NGN = 500;

export const SUPPORTED_FIATS: readonly SupportedFiat[] = [
  'NGN',
  'USD',
  'EUR',
  'GBP',
  'CAD',
  'AUD',
  'JPY',
  'PHP',
  'MYR',
] as const;

export const FIAT_SYMBOLS: Record<SupportedFiat, string> = {
  NGN: '₦',
  USD: '$',
  EUR: '€',
  GBP: '£',
  CAD: 'CA$',
  AUD: 'A$',
  JPY: '¥',
  PHP: '₱',
  MYR: 'RM',
};

export type PaymentChannel =
  | 'paystack'
  | 'flutterwave'
  | 'korapay'
  | 'monnify'
  | 'restaurant'
  | 'supermarket'
  | 'shop'
  | 'manual';

export type FundingStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'FEE_ALLOCATED'
  | 'FUNDED'
  | 'FAILED';

export type TransferStatus =
  | 'CREATED'
  | 'FUNDS_RESERVED'
  | 'ACCOUNT_VERIFIED'
  | 'TRANSFER_PENDING'
  | 'TRANSFER_SUCCESS'
  | 'TRANSFER_FAILED'
  | 'TRANSFER_REFUNDED'
  | 'FUNDS_RELEASED';

export interface NigerianBank {
  code: string;
  name: string;
  aliases?: string[];
}

export type PayoutProviderName =
  | 'paj-production'
  | 'paj-staging'
  | 'nomba-live'
  | 'nomba-sandbox'
  | 'local-nomba-simulator';

export interface BankAccountLookupResult {
  accountNumber: string;
  bankCode: string;
  bankName: string;
  accountName: string;
  verified: boolean;
  provider: PayoutProviderName;
}

export interface FeeBreakdown {
  netFundingUsd: number;
  platformFeeUsd: number;
  totalChargeUsd: number;
  feeBps: number;
  minFeeUsd: number;
}

/**
 * Computes explicit funding fee split:
 * When the user funds their generated Solana wallet, netFundingUsd credits
 * their Spree spending balance and platformFeeUsd routes to Spree's treasury wallet.
 * At checkout/transfer time, 100% of the exact NGN amount goes to the merchant/shop.
 */
export function calculateFundingFee(
  netFundingUsd: number,
  feeBps = 100,
  minFeeUsd = 0.1
): FeeBreakdown {
  const cleanNet = Math.max(0, roundUsd(netFundingUsd));
  const pctFee = roundUsd((cleanNet * feeBps) / 10_000);
  const platformFeeUsd = cleanNet === 0 ? 0 : Math.max(minFeeUsd, pctFee);
  return {
    netFundingUsd: cleanNet,
    platformFeeUsd: roundUsd(platformFeeUsd),
    totalChargeUsd: roundUsd(cleanNet + platformFeeUsd),
    feeBps,
    minFeeUsd,
  };
}

export function roundUsd(value: number): number {
  return Math.round(value * 100) / 100;
}

export function roundCrypto(value: number, decimals = 6): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export interface CoinGeckoAttribution {
  text: string;
  url: string;
  plan: 'pro' | 'demo' | 'fallback';
  fetchedAt: string;
}

export interface AssetHealthSignal {
  asset: SupportedAsset;
  priceUsd: number;
  priceNgn: number;
  change24hPct: number;
  pegDeviationPct: number | null;
  topPoolLiquidityUsd: number | null;
  status: 'HEALTHY' | 'CAUTION' | 'VOLATILE';
  summary: string;
}

export interface CheckoutQuoteResponse {
  fiatCurrency: SupportedFiat;
  fiatAmount: number;
  ngnAmount: number;
  usdEquivalent: number;
  ngnPerUsdRate: number;
  fxRateToUsd: number;
  traditionalCardEstimatedUsd: number;
  estimatedSavingsUsd: number;
  assets: Record<
    SupportedAsset,
    {
      priceInFiat: number;
      priceInNgn: number;
      priceInUsd: number;
      cryptoAmount: number;
      change24hPct: number;
    }
  >;
  attribution: CoinGeckoAttribution;
}

export interface WalletTokenHolding {
  symbol: string;
  name: string;
  address: string;
  tokenType: string;
  balance: number;
  priceUsd: number;
  valueUsd: number;
  valueInHomeFiat: number;
  change24hPct: number | null;
  liquidityUsd: number | null;
  isFundingSupported: boolean;
}

export interface WalletScanResponse {
  walletAddress: string;
  homeCurrency: SupportedFiat;
  totalValueUsd: number;
  totalValueHomeFiat: number;
  spendableSupportedUsd: number;
  holdings: WalletTokenHolding[];
  source: 'coingecko-onchain' | 'solana-devnet-rpc';
  attribution: CoinGeckoAttribution;
}

export interface UserAccountSummary {
  userId: string;
  fullName: string;
  email: string;
  depositWalletAddress: string;
  solanaNetwork: 'devnet' | 'mainnet-beta';
  availableBalanceUsd: number;
  reservedBalanceUsd: number;
  totalFundedUsd: number;
  totalPlatformFeesPaidUsd: number;
  nombaProvider: PayoutProviderName;
  createdAt: string;
}

export interface BankTransferRecord {
  id: string;
  userId: string;
  merchantName: string;
  merchantUrl: string;
  channel: PaymentChannel;
  bankCode: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
  ngnAmount: number;
  usdAmount: number;
  ngnPerUsdRate: number;
  solPriceAtCheckout: number;
  solEquivalentAtCheckout: number;
  status: TransferStatus;
  nombaTxRef: string;
  nombaOrderId: string | null;
  nombaProvider: PayoutProviderName;
  senderName: string;
  narration: string;
  failureReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FundingRecord {
  id: string;
  userId: string;
  depositWalletAddress: string;
  asset: SupportedAsset;
  cryptoAmount: number;
  netFundingUsd: number;
  platformFeeUsd: number;
  totalUsd: number;
  assetPriceUsd: number;
  depositSignature: string;
  explorerUrl: string;
  fundingVaultAddress: string;
  treasuryWalletAddress: string;
  status: FundingStatus;
  createdAt: string;
}

export interface ReceiptThenVsNow {
  transferId: string;
  merchantName: string;
  ngnAmount: number;
  usdAtPurchase: number;
  solAtPurchase: number;
  solPriceAtPurchase: number;
  solPriceNow: number;
  valueOfSameSolTodayUsd: number;
  differenceUsd: number;
  plainEnglishSummary: string;
  attribution: CoinGeckoAttribution;
}

export * from './smartPaste.js';
