export type SupportedAsset = 'USDC' | 'USDT' | 'SOL';

export type TransferStatus =
  | 'TRANSFER_INITIATED'
  | 'TRANSFER_PENDING'
  | 'TRANSFER_SUCCESS'
  | 'TRANSFER_FAILED'
  | 'TRANSFER_REFUNDED';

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
  nombaProvider: string;
  createdAt: string;
}

export interface FundingRecord {
  id: string;
  userId: string;
  asset: SupportedAsset;
  cryptoAmount: number;
  netFundingUsd: number;
  platformFeeUsd: number;
  totalUsd: number;
  assetPriceUsd: number;
  depositSignature: string;
  explorerUrl: string;
  status: string;
  createdAt: string;
}

export interface BankTransferRecord {
  id: string;
  userId: string;
  merchantName: string;
  merchantUrl?: string | null;
  channel: string;
  bankCode: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
  ngnAmount: number;
  usdAmount: number;
  ngnPerUsdRate: number;
  status: TransferStatus;
  failureReason?: string | null;
  createdAt: string;
}

export interface NigerianBank {
  code: string;
  name: string;
}

export interface CheckoutQuoteResponse {
  ngnAmount: number;
  usdEquivalent: number;
  feeBps: number;
  feeNgn: number;
  feeUsd: number;
  totalNgnWithFee: number;
  totalUsdWithFee: number;
  ngnPerUsdRate: number;
}

export interface BankAccountLookupResult {
  accountNumber: string;
  accountName: string;
  bankCode: string;
  bankName: string;
  verified: boolean;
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
}

export interface DetectedCheckout {
  merchantName: string;
  merchantUrl: string;
  channel: string;
  bankName: string;
  bankCode: string;
  accountNumber: string;
  ngnAmount: number;
}

export interface CachedSnapshot {
  userId: string;
  account: UserAccountSummary;
  fundings: FundingRecord[];
  transfers: BankTransferRecord[];
  banks: NigerianBank[];
  ngnPerUsdRate: number;
  cachedAt: number;
}

export const MIN_TRANSFER_NGN = 500;
export const DEFAULT_API_URL = 'https://spree-api-production.up.railway.app';
