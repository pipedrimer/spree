import type {
  AssetHealthSignal,
  BankAccountLookupResult,
  BankTransferRecord,
  CheckoutQuoteResponse,
  CoinGeckoAttribution,
  FundingRecord,
  NigerianBank,
  PaymentChannel,
  PayoutProviderName,
  ReceiptThenVsNow,
  SupportedAsset,
  UserAccountSummary,
  WalletScanResponse,
} from '@spree/shared';

export const API_BASE =
  (import.meta.env.VITE_API_URL as string | undefined) ||
  'https://spree-api-production.up.railway.app';

export interface LedgerEntryItem {
  id: string;
  entryType: string;
  amountUsd: number;
  balanceBucket: string;
  refId: string;
  note: string;
  createdAt: string;
}

export interface HealthInfo {
  status: string;
  databaseEngine?: string;
  authProvider?: string;
  market: string;
  solanaNetwork: string;
  nombaProvider: PayoutProviderName;
  coingeckoPlan: string;
  platformFeeBps: number;
  platformMinFeeUsd: number;
  fundingVaultAddress: string;
  treasuryWalletAddress: string;
}

export function getStoredWebAuth(): {
  userId: string;
  authToken: string;
  authSession: string;
} {
  try {
    return {
      userId: localStorage.getItem('spree_web_user_id') || '',
      authToken: localStorage.getItem('spree_web_auth_token') || '',
      authSession: localStorage.getItem('spree_web_auth_session') || '',
    };
  } catch {
    return { userId: '', authToken: '', authSession: '' };
  }
}

export function saveStoredWebAuth(partial: {
  userId?: string;
  authToken?: string;
  authSession?: string;
}): void {
  try {
    if (partial.userId !== undefined) localStorage.setItem('spree_web_user_id', partial.userId);
    if (partial.authToken !== undefined) {
      localStorage.setItem('spree_web_auth_token', partial.authToken);
    }
    if (partial.authSession !== undefined) {
      localStorage.setItem('spree_web_auth_session', partial.authSession);
    }
  } catch {
    // ignore storage errors
  }
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const stored = getStoredWebAuth();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init?.headers as Record<string, string> | undefined) ?? {}),
  };
  if (stored.authToken) headers.Authorization = `Bearer ${stored.authToken}`;
  if (stored.authSession) headers['X-Spree-Session'] = stored.authSession;

  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
  });

  const refreshed = res.headers.get('X-Spree-Refreshed-Token');
  if (refreshed) {
    saveStoredWebAuth({ authToken: refreshed });
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `API error (${res.status})`);
  }
  return data as T;
}

export const client = {
  getHealth() {
    return apiFetch<HealthInfo>('/api/health');
  },

  sendOtp(email: string) {
    return apiFetch<{ sent: boolean; email: string; isExistingUser?: boolean }>(
      '/api/auth/otp/send',
      {
        method: 'POST',
        body: JSON.stringify({ email }),
      }
    );
  },

  verifyOtp(payload: { email: string; otp: string; fullName?: string }) {
    return apiFetch<{
      account: UserAccountSummary;
      isNewUser: boolean;
      token: string;
      sessionCookie: string;
    }>('/api/auth/otp/verify', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  signup(payload: { fullName: string; email: string }) {
    return apiFetch<{ account: UserAccountSummary; isNewUser: boolean }>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getAccount(userId: string) {
    return apiFetch<{
      account: UserAccountSummary;
      fundings: FundingRecord[];
      transfers: BankTransferRecord[];
      ledger: LedgerEntryItem[];
    }>(`/api/account/${encodeURIComponent(userId)}`);
  },

  listBanks() {
    return apiFetch<{ banks: NigerianBank[]; provider: string }>('/api/banks');
  },

  lookupAccount(payload: { accountNumber: string; bankCode: string; merchantHint?: string }) {
    return apiFetch<BankAccountLookupResult>('/api/transfers/lookup', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  sendTransfer(payload: {
    userId: string;
    merchantName: string;
    merchantUrl?: string;
    channel: PaymentChannel;
    bankCode: string;
    accountNumber: string;
    ngnAmount: number;
    narration?: string;
    simulatePending?: boolean;
  }) {
    return apiFetch<{
      transfer: BankTransferRecord;
      account: UserAccountSummary;
      message: string;
      quote: CheckoutQuoteResponse;
    }>('/api/transfers/send', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  triggerNombaWebhook(payload: {
    nombaTxRef: string;
    eventType: 'payout_success' | 'payout_failed' | 'payout_refund';
    reason?: string;
  }) {
    return apiFetch<{
      received: boolean;
      transfer: BankTransferRecord;
      account: UserAccountSummary;
    }>('/api/webhooks/nomba', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getQuote(ngnAmount: number) {
    return apiFetch<CheckoutQuoteResponse>(
      `/api/market/quote?amount=${encodeURIComponent(ngnAmount)}&currency=NGN`
    );
  },

  getHealthGuard() {
    return apiFetch<{
      signals: AssetHealthSignal[];
      recommendedAsset: SupportedAsset;
      ngnPerUsdRate: number;
      headline: string;
      attribution: CoinGeckoAttribution;
    }>('/api/market/health-guard');
  },

  getSolSparkline() {
    return apiFetch<{
      points: Array<{ ts: number; priceUsd: number }>;
      attribution: CoinGeckoAttribution;
    }>('/api/market/sparkline/sol');
  },

  scanDepositWallet(depositWalletAddress: string) {
    return apiFetch<WalletScanResponse>(
      `/api/market/wallet-scan/${encodeURIComponent(depositWalletAddress)}?currency=NGN`
    );
  },

  checkOnchainDeposit(userId: string) {
    return apiFetch<{
      depositWalletAddress: string;
      explorerUrl: string;
      balances: { SOL: number; USDC: number; USDT: number };
      detectedUsd: number;
      detectedNgn: number;
    }>(`/api/funding/deposit-check/${encodeURIComponent(userId)}`);
  },

  claimDeposit(payload: {
    userId: string;
    asset: SupportedAsset;
    netFundingUsd: number;
    useDevnetDemo?: boolean;
  }) {
    return apiFetch<{
      funding: FundingRecord;
      account: UserAccountSummary;
      isSimulatedDevnetDemo: boolean;
    }>('/api/funding/claim', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getThenVsNow(transferId: string) {
    return apiFetch<ReceiptThenVsNow>(
      `/api/market/receipt-then-vs-now/${encodeURIComponent(transferId)}`
    );
  },
};
