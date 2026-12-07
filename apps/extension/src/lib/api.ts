import type {
  AssetHealthSignal,
  BankAccountLookupResult,
  BankTransferRecord,
  CheckoutQuoteResponse,
  CoinGeckoAttribution,
  FundingRecord,
  NigerianBank,
  PaymentChannel,
  ReceiptThenVsNow,
  SupportedAsset,
  UserAccountSummary,
} from '@spree/shared';

export const DEFAULT_API_URL =
  (import.meta.env.VITE_API_URL as string | undefined) ||
  'https://spree-api-production.up.railway.app';

function normalizeApiUrl(raw: unknown): string {
  const s = typeof raw === 'string' ? raw.trim() : '';
  if (!s || /^https?:\/\/(?:localhost|127\.0\.0\.1)/i.test(s)) {
    return DEFAULT_API_URL;
  }
  return s.replace(/\/+$/, '');
}

export interface StoredSettings {
  apiUrl: string;
  userId: string;
  authToken: string;
  authSession: string;
  pendingOtpEmail: string;
  pendingOtpName: string;
  pendingOtpSentAt: number;
}

export async function getStoredSettings(): Promise<StoredSettings> {
  if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    const res = await chrome.storage.local.get([
      'apiUrl',
      'userId',
      'authToken',
      'authSession',
      'pendingOtpEmail',
      'pendingOtpName',
      'pendingOtpSentAt',
    ]);
    const apiUrl = normalizeApiUrl(res.apiUrl);
    if (res.apiUrl && res.apiUrl !== apiUrl) {
      await chrome.storage.local.set({ apiUrl });
    }
    return {
      apiUrl,
      userId: (res.userId as string) || '',
      authToken: (res.authToken as string) || '',
      authSession: (res.authSession as string) || '',
      pendingOtpEmail: (res.pendingOtpEmail as string) || '',
      pendingOtpName: (res.pendingOtpName as string) || '',
      pendingOtpSentAt: Number(res.pendingOtpSentAt) || 0,
    };
  }
  const apiUrl = normalizeApiUrl(localStorage.getItem('spree_api_url'));
  localStorage.setItem('spree_api_url', apiUrl);
  return {
    apiUrl,
    userId: localStorage.getItem('spree_user_id') || '',
    authToken: localStorage.getItem('spree_auth_token') || '',
    authSession: localStorage.getItem('spree_auth_session') || '',
    pendingOtpEmail: localStorage.getItem('spree_pending_otp_email') || '',
    pendingOtpName: localStorage.getItem('spree_pending_otp_name') || '',
    pendingOtpSentAt: Number(localStorage.getItem('spree_pending_otp_sent_at')) || 0,
  };
}

export async function saveStoredSettings(partial: Partial<StoredSettings>): Promise<void> {
  if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    await chrome.storage.local.set(partial);
    return;
  }
  if (partial.apiUrl !== undefined) localStorage.setItem('spree_api_url', partial.apiUrl);
  if (partial.userId !== undefined) localStorage.setItem('spree_user_id', partial.userId);
  if (partial.authToken !== undefined) localStorage.setItem('spree_auth_token', partial.authToken);
  if (partial.authSession !== undefined) {
    localStorage.setItem('spree_auth_session', partial.authSession);
  }
  if (partial.pendingOtpEmail !== undefined) {
    localStorage.setItem('spree_pending_otp_email', partial.pendingOtpEmail);
  }
  if (partial.pendingOtpName !== undefined) {
    localStorage.setItem('spree_pending_otp_name', partial.pendingOtpName);
  }
  if (partial.pendingOtpSentAt !== undefined) {
    localStorage.setItem('spree_pending_otp_sent_at', String(partial.pendingOtpSentAt));
  }
}

async function request<T>(apiUrl: string, path: string, init?: RequestInit): Promise<T> {
  const stored = await getStoredSettings();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init?.headers as Record<string, string> | undefined) ?? {}),
  };
  if (stored.authToken) {
    headers.Authorization = `Bearer ${stored.authToken}`;
  }
  if (stored.authSession) {
    headers['X-Spree-Session'] = stored.authSession;
  }

  const res = await fetch(`${apiUrl}${path}`, {
    ...init,
    headers,
  });

  const refreshed = res.headers.get('X-Spree-Refreshed-Token');
  if (refreshed) {
    await saveStoredSettings({ authToken: refreshed });
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const spreeApi = {
  sendOtp(apiUrl: string, email: string) {
    return request<{ sent: boolean; email: string }>(apiUrl, '/api/auth/otp/send', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },

  verifyOtp(apiUrl: string, payload: { email: string; otp: string; fullName?: string }) {
    return request<{
      account: UserAccountSummary;
      isNewUser: boolean;
      token: string;
      sessionCookie: string;
    }>(apiUrl, '/api/auth/otp/verify', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  signup(apiUrl: string, payload: { fullName: string; email: string }) {
    return request<{ account: UserAccountSummary; isNewUser: boolean }>(
      apiUrl,
      '/api/auth/signup',
      { method: 'POST', body: JSON.stringify(payload) }
    );
  },

  getAccount(apiUrl: string, userId: string) {
    return request<{
      account: UserAccountSummary;
      fundings: FundingRecord[];
      transfers: BankTransferRecord[];
    }>(apiUrl, `/api/account/${encodeURIComponent(userId)}`);
  },

  listBanks(apiUrl: string) {
    return request<{ banks: NigerianBank[]; provider: string }>(apiUrl, '/api/banks');
  },

  lookupAccount(
    apiUrl: string,
    payload: { accountNumber: string; bankCode: string; merchantHint?: string }
  ) {
    return request<BankAccountLookupResult>(apiUrl, '/api/transfers/lookup', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  sendTransfer(
    apiUrl: string,
    payload: {
      userId: string;
      merchantName: string;
      merchantUrl?: string;
      channel: PaymentChannel;
      bankCode: string;
      accountNumber: string;
      ngnAmount: number;
      narration?: string;
    }
  ) {
    return request<{
      transfer: BankTransferRecord;
      account: UserAccountSummary;
      message: string;
      quote: CheckoutQuoteResponse;
    }>(apiUrl, '/api/transfers/send', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getQuote(apiUrl: string, ngnAmount: number) {
    return request<CheckoutQuoteResponse>(
      apiUrl,
      `/api/market/quote?amount=${encodeURIComponent(ngnAmount)}&currency=NGN`
    );
  },

  getHealthGuard(apiUrl: string) {
    return request<{
      signals: AssetHealthSignal[];
      recommendedAsset: SupportedAsset;
      ngnPerUsdRate: number;
      headline: string;
      attribution: CoinGeckoAttribution;
    }>(apiUrl, '/api/market/health-guard');
  },

  checkDepositWallet(apiUrl: string, userId: string) {
    return request<{
      depositWalletAddress: string;
      explorerUrl: string;
      balances: { SOL: number; USDC: number; USDT: number };
      detectedUsd: number;
      detectedNgn: number;
    }>(apiUrl, `/api/funding/deposit-check/${encodeURIComponent(userId)}`);
  },

  claimDeposit(
    apiUrl: string,
    payload: {
      userId: string;
      asset: SupportedAsset;
      netFundingUsd: number;
      useDevnetDemo?: boolean;
    }
  ) {
    return request<{
      funding: FundingRecord;
      account: UserAccountSummary;
      isSimulatedDevnetDemo: boolean;
    }>(apiUrl, '/api/funding/claim', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getThenVsNow(apiUrl: string, transferId: string) {
    return request<ReceiptThenVsNow>(
      apiUrl,
      `/api/market/receipt-then-vs-now/${encodeURIComponent(transferId)}`
    );
  },
};
