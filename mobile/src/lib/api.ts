import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import {
  BankAccountLookupResult,
  BankTransferRecord,
  CachedSnapshot,
  CheckoutQuoteResponse,
  DEFAULT_API_URL,
  FundingRecord,
  NigerianBank,
  ReceiptThenVsNow,
  UserAccountSummary,
} from './types';

const KEYS = {
  userId: 'spree_user_id',
  authToken: 'spree_auth_token',
  authSession: 'spree_auth_session',
  pendingOtpEmail: 'spree_pending_otp_email',
  pendingOtpName: 'spree_pending_otp_name',
  pendingOtpSentAt: 'spree_pending_otp_sent_at',
  onboardingDone: 'spree_onboarding_done',
  balanceUnit: 'spree_balance_unit',
  snapshot: 'spree_account_snapshot',
} as const;

export interface StoredSession {
  userId: string;
  authToken: string;
  authSession: string;
  pendingOtpEmail: string;
  pendingOtpName: string;
  pendingOtpSentAt: number;
  onboardingDone: boolean;
  balanceUnit: 'NGN' | 'USDC';
}

async function getSecure(key: string): Promise<string> {
  if (Platform.OS === 'web') {
    return (await AsyncStorage.getItem(key)) ?? '';
  }
  try {
    return (await SecureStore.getItemAsync(key)) ?? '';
  } catch {
    return (await AsyncStorage.getItem(key)) ?? '';
  }
}

async function setSecure(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    if (value) await AsyncStorage.setItem(key, value);
    else await AsyncStorage.removeItem(key);
    return;
  }
  try {
    if (value) await SecureStore.setItemAsync(key, value);
    else await SecureStore.deleteItemAsync(key);
  } catch {
    if (value) await AsyncStorage.setItem(key, value);
    else await AsyncStorage.removeItem(key);
  }
}

export async function getStoredSession(): Promise<StoredSession> {
  const [
    userId,
    authToken,
    authSession,
    pendingOtpEmail,
    pendingOtpName,
    pendingOtpSentAtRaw,
    onboardingDoneRaw,
    balanceUnitRaw,
  ] = await Promise.all([
    AsyncStorage.getItem(KEYS.userId),
    getSecure(KEYS.authToken),
    getSecure(KEYS.authSession),
    AsyncStorage.getItem(KEYS.pendingOtpEmail),
    AsyncStorage.getItem(KEYS.pendingOtpName),
    AsyncStorage.getItem(KEYS.pendingOtpSentAt),
    AsyncStorage.getItem(KEYS.onboardingDone),
    AsyncStorage.getItem(KEYS.balanceUnit),
  ]);

  return {
    userId: userId ?? '',
    authToken,
    authSession,
    pendingOtpEmail: pendingOtpEmail ?? '',
    pendingOtpName: pendingOtpName ?? '',
    pendingOtpSentAt: Number(pendingOtpSentAtRaw) || 0,
    onboardingDone: onboardingDoneRaw === '1',
    balanceUnit: balanceUnitRaw === 'USDC' ? 'USDC' : 'NGN',
  };
}

export async function saveStoredSession(partial: Partial<StoredSession>): Promise<void> {
  const ops: Array<Promise<void>> = [];
  if (partial.userId !== undefined) {
    ops.push(
      partial.userId
        ? AsyncStorage.setItem(KEYS.userId, partial.userId)
        : AsyncStorage.removeItem(KEYS.userId)
    );
  }
  if (partial.authToken !== undefined) ops.push(setSecure(KEYS.authToken, partial.authToken));
  if (partial.authSession !== undefined) ops.push(setSecure(KEYS.authSession, partial.authSession));
  if (partial.pendingOtpEmail !== undefined) {
    ops.push(
      partial.pendingOtpEmail
        ? AsyncStorage.setItem(KEYS.pendingOtpEmail, partial.pendingOtpEmail)
        : AsyncStorage.removeItem(KEYS.pendingOtpEmail)
    );
  }
  if (partial.pendingOtpName !== undefined) {
    ops.push(
      partial.pendingOtpName
        ? AsyncStorage.setItem(KEYS.pendingOtpName, partial.pendingOtpName)
        : AsyncStorage.removeItem(KEYS.pendingOtpName)
    );
  }
  if (partial.pendingOtpSentAt !== undefined) {
    ops.push(
      partial.pendingOtpSentAt > 0
        ? AsyncStorage.setItem(KEYS.pendingOtpSentAt, String(partial.pendingOtpSentAt))
        : AsyncStorage.removeItem(KEYS.pendingOtpSentAt)
    );
  }
  if (partial.onboardingDone !== undefined) {
    ops.push(AsyncStorage.setItem(KEYS.onboardingDone, partial.onboardingDone ? '1' : '0'));
  }
  if (partial.balanceUnit !== undefined) {
    ops.push(AsyncStorage.setItem(KEYS.balanceUnit, partial.balanceUnit));
  }
  await Promise.all(ops);
}

let snapshotQueue: Promise<void> = Promise.resolve();

export async function getCachedSnapshot(expectedUserId?: string): Promise<CachedSnapshot | null> {
  try {
    const raw = await AsyncStorage.getItem(KEYS.snapshot);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedSnapshot> | null;
    if (!parsed || typeof parsed.userId !== 'string' || !parsed.userId || !parsed.account) {
      return null;
    }
    if (expectedUserId && parsed.userId !== expectedUserId) return null;
    return {
      userId: parsed.userId,
      account: parsed.account,
      fundings: Array.isArray(parsed.fundings) ? parsed.fundings : [],
      transfers: Array.isArray(parsed.transfers) ? parsed.transfers : [],
      banks: Array.isArray(parsed.banks) ? parsed.banks : [],
      ngnPerUsdRate:
        typeof parsed.ngnPerUsdRate === 'number' && parsed.ngnPerUsdRate > 0
          ? parsed.ngnPerUsdRate
          : 1435,
      cachedAt: Number(parsed.cachedAt) || 0,
    };
  } catch {
    return null;
  }
}

export function saveCachedSnapshot(
  userId: string,
  patch: Partial<Omit<CachedSnapshot, 'userId' | 'cachedAt'>>
): Promise<void> {
  if (!userId) return Promise.resolve();
  snapshotQueue = snapshotQueue
    .catch(() => undefined)
    .then(async () => {
      const currentUserId = await AsyncStorage.getItem(KEYS.userId);
      if (currentUserId !== userId) return;
      const prev = await getCachedSnapshot(userId);
      const account = patch.account ?? prev?.account;
      if (!account) return;
      const next: CachedSnapshot = {
        userId,
        account,
        fundings: patch.fundings ?? prev?.fundings ?? [],
        transfers: patch.transfers ?? prev?.transfers ?? [],
        banks: patch.banks ?? prev?.banks ?? [],
        ngnPerUsdRate:
          typeof patch.ngnPerUsdRate === 'number' && patch.ngnPerUsdRate > 0
            ? patch.ngnPerUsdRate
            : prev?.ngnPerUsdRate || 1435,
        cachedAt: Date.now(),
      };
      await AsyncStorage.setItem(KEYS.snapshot, JSON.stringify(next));
    });
  return snapshotQueue;
}

export function clearCachedSnapshot(): Promise<void> {
  snapshotQueue = snapshotQueue
    .catch(() => undefined)
    .then(async () => {
      await AsyncStorage.removeItem(KEYS.snapshot);
    });
  return snapshotQueue;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const [authToken, authSession] = await Promise.all([
    getSecure(KEYS.authToken),
    getSecure(KEYS.authSession),
  ]);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init?.headers as Record<string, string> | undefined) ?? {}),
  };
  if (authToken) headers.Authorization = `Bearer ${authToken}`;
  if (authSession) headers['X-Spree-Session'] = authSession;

  const res = await fetch(`${DEFAULT_API_URL}${path}`, { ...init, headers });

  const refreshed = res.headers.get('X-Spree-Refreshed-Token');
  if (refreshed) {
    await setSecure(KEYS.authToken, refreshed);
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const spreeApi = {
  sendOtp(email: string) {
    return request<{ sent: boolean; email: string }>('/api/auth/otp/send', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },

  verifyOtp(payload: { email: string; otp: string; fullName?: string }) {
    return request<{
      account: UserAccountSummary;
      isNewUser: boolean;
      token: string;
      sessionCookie: string;
    }>('/api/auth/otp/verify', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getAccount(userId: string) {
    return request<{
      account: UserAccountSummary;
      fundings: FundingRecord[];
      transfers: BankTransferRecord[];
    }>(`/api/account/${encodeURIComponent(userId)}`);
  },

  getHealthGuard() {
    return request<{ ngnPerUsdRate: number }>('/api/market/health-guard');
  },

  listBanks() {
    return request<{ banks: NigerianBank[] }>('/api/banks');
  },

  getQuote(amountNgn: number) {
    return request<CheckoutQuoteResponse>(
      `/api/market/quote?amount=${encodeURIComponent(String(amountNgn))}&currency=NGN`
    );
  },

  lookupAccount(payload: { accountNumber: string; bankCode: string; merchantHint?: string }) {
    return request<BankAccountLookupResult>('/api/transfers/lookup', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  sendTransfer(payload: {
    userId: string;
    merchantName: string;
    merchantUrl?: string;
    channel: string;
    bankCode: string;
    accountNumber: string;
    ngnAmount: number;
    narration?: string;
  }) {
    return request<{
      transfer: BankTransferRecord;
      account: UserAccountSummary;
      message: string;
    }>('/api/transfers/send', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getTransfer(transferId: string) {
    return request<{ transfer: BankTransferRecord }>(
      `/api/transfers/${encodeURIComponent(transferId)}`
    );
  },

  getThenVsNow(transferId: string) {
    return request<ReceiptThenVsNow>(
      `/api/market/receipt-then-vs-now/${encodeURIComponent(transferId)}`
    );
  },
};
