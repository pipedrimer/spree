import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import QRCode from 'react-native-qrcode-svg';
import {
  ArrowDownLeft,
  ArrowRight,
  Check,
  Copy,
  ExternalLink,
  Globe,
  HelpCircle,
  History,
  LogOut,
  RefreshCw,
  ShoppingBag,
} from 'lucide-react-native';
import {
  clearCachedSnapshot,
  getCachedSnapshot,
  getStoredSession,
  saveCachedSnapshot,
  saveStoredSession,
  spreeApi,
} from './src/lib/api';
import {
  BankTransferRecord,
  FundingRecord,
  NigerianBank,
  ReceiptThenVsNow,
  TransferStatus,
  UserAccountSummary,
} from './src/lib/types';
import { FooterBar, SpreeMark, SpreeWordmark } from './src/components/SpreeBrand';
import { OnboardingSlides } from './src/components/OnboardingSlides';
import { ShopBrowserModal } from './src/components/ShopBrowserModal';

type TabKey = 'shop' | 'add' | 'activity';

const FEATURED_STORES = [
  { name: 'Jumia', tag: 'Marketplace', url: 'https://www.jumia.com.ng' },
  { name: 'Chowdeck', tag: 'Food & Grocery', url: 'https://chowdeck.com' },
  { name: 'Konga', tag: 'Marketplace', url: 'https://www.konga.com' },
  { name: 'Jiji', tag: 'Classifieds', url: 'https://jiji.ng' },
  { name: 'Selar', tag: 'Digital Stores', url: 'https://selar.com' },
  { name: 'Bumpa', tag: 'Social Shops', url: 'https://www.getbumpa.com' },
  { name: 'Air Peace', tag: 'Flights', url: 'https://flyairpeace.com' },
  { name: 'SPREE Demo', tag: 'Try Checkout', url: 'https://spendingspree.xyz/demo' },
];

function formatStatus(status: TransferStatus): { label: string; bg: string; fg: string } {
  switch (status) {
    case 'TRANSFER_SUCCESS':
      return { label: 'Paid', bg: 'rgba(184,255,87,0.16)', fg: '#B8FF57' };
    case 'TRANSFER_PENDING':
      return { label: 'Sending', bg: 'rgba(245,158,11,0.16)', fg: '#FCD34D' };
    case 'TRANSFER_REFUNDED':
      return { label: 'Refunded', bg: 'rgba(56,189,248,0.16)', fg: '#7DD3FC' };
    case 'TRANSFER_FAILED':
      return { label: 'Failed', bg: 'rgba(239,68,68,0.16)', fg: '#FCA5A5' };
    default:
      return { label: 'Starting', bg: 'rgba(255,255,255,0.1)', fg: '#D4D4D8' };
  }
}

function formatActivityTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  const timeStr = date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  if (sameDay) return `Today, ${timeStr}`;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    date.getFullYear() === yesterday.getFullYear() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getDate() === yesterday.getDate();
  if (isYesterday) return `Yesterday, ${timeStr}`;
  const dateStr = date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  return `${dateStr}, ${timeStr}`;
}

function SpreeMobileApp() {
  const [booting, setBooting] = useState(true);
  const [tab, setTab] = useState<TabKey>('shop');
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [balanceUnit, setBalanceUnit] = useState<'NGN' | 'USDC'>('NGN');
  const [userId, setUserId] = useState('');

  // Passwordless Email OTP auth
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [otpStep, setOtpStep] = useState<'email' | 'code'>('email');
  const [otpCode, setOtpCode] = useState('');

  // Account & live data
  const [account, setAccount] = useState<UserAccountSummary | null>(null);
  const [fundings, setFundings] = useState<FundingRecord[]>([]);
  const [transfers, setTransfers] = useState<BankTransferRecord[]>([]);
  const [banks, setBanks] = useState<NigerianBank[]>([]);
  const [ngnPerUsdRate, setNgnPerUsdRate] = useState<number>(1435);

  // Shop Browser modal state
  const [storeInput, setStoreInput] = useState('');
  const [browserOpen, setBrowserOpen] = useState(false);
  const [browserUrl, setBrowserUrl] = useState('https://spendingspree.xyz/demo');

  // UI feedback
  const [loading, setLoading] = useState(false);
  const [copiedAddr, setCopiedAddr] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [thenVsNow, setThenVsNow] = useState<ReceiptThenVsNow | null>(null);

  // Hydrate saved session + cached balance snapshot on launch (zero ₦0 flash)
  useEffect(() => {
    void (async () => {
      try {
        const saved = await getStoredSession();
        setBalanceUnit(saved.balanceUnit);
        setShowOnboarding(!saved.onboardingDone);

        if (saved.userId) {
          const cached = await getCachedSnapshot(saved.userId);
          if (cached) {
            setAccount(cached.account);
            setFundings(cached.fundings);
            setTransfers(cached.transfers);
            if (cached.banks.length > 0) setBanks(cached.banks);
            if (cached.ngnPerUsdRate > 0) setNgnPerUsdRate(cached.ngnPerUsdRate);
          }
          setUserId(saved.userId);
        } else {
          const otpFresh =
            Boolean(saved.pendingOtpEmail) &&
            Date.now() - saved.pendingOtpSentAt < 15 * 60_000;
          if (otpFresh) {
            setEmail(saved.pendingOtpEmail);
            setFullName(saved.pendingOtpName);
            setOtpStep('code');
            setNotice(`Enter the 6-digit code sent to ${saved.pendingOtpEmail}`);
          } else {
            if (saved.pendingOtpEmail) setEmail(saved.pendingOtpEmail);
            if (saved.pendingOtpName) setFullName(saved.pendingOtpName);
          }
        }
      } finally {
        setBooting(false);
      }
    })();
  }, []);

  const refreshAll = useCallback(async (targetUserId: string) => {
    if (!targetUserId) return;
    setLoading(true);
    setError(null);

    const banksPromise = spreeApi
      .listBanks()
      .then((res) => {
        setBanks(res.banks);
        return res.banks;
      })
      .catch(() => null);

    const guardPromise = spreeApi
      .getHealthGuard()
      .then((res) => {
        if (res.ngnPerUsdRate > 0) setNgnPerUsdRate(res.ngnPerUsdRate);
        return res;
      })
      .catch(() => null);

    try {
      const accRes = await spreeApi.getAccount(targetUserId);
      setAccount(accRes.account);
      setFundings(accRes.fundings);
      setTransfers(accRes.transfers);
      void saveCachedSnapshot(targetUserId, {
        account: accRes.account,
        fundings: accRes.fundings,
        transfers: accRes.transfers,
      });
      void guardPromise.then((g) => {
        if (!g) return;
        void saveCachedSnapshot(targetUserId, {
          account: accRes.account,
          ngnPerUsdRate: g.ngnPerUsdRate,
        });
      });
      void banksPromise.then((b) => {
        if (!b) return;
        void saveCachedSnapshot(targetUserId, {
          account: accRes.account,
          banks: b,
        });
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach SPREE';
      if (/not found|please sign in|forbidden/i.test(msg)) {
        setUserId('');
        setAccount(null);
        setFundings([]);
        setTransfers([]);
        await Promise.all([
          saveStoredSession({ userId: '', authToken: '', authSession: '' }),
          clearCachedSnapshot(),
        ]);
        return;
      }
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!userId) return;
    void refreshAll(userId);
    const interval = setInterval(() => {
      void spreeApi
        .getAccount(userId)
        .then((res) => {
          setAccount(res.account);
          setFundings(res.fundings);
          setTransfers(res.transfers);
          void saveCachedSnapshot(userId, {
            account: res.account,
            fundings: res.fundings,
            transfers: res.transfers,
          });
        })
        .catch(() => null);
    }, 10_000);
    return () => clearInterval(interval);
  }, [userId, refreshAll]);

  async function handleSendOtp() {
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = fullName.trim();
    if (!cleanEmail) {
      setError('Enter your email address');
      return;
    }
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      await spreeApi.sendOtp(cleanEmail);
      await saveStoredSession({
        pendingOtpEmail: cleanEmail,
        pendingOtpName: cleanName,
        pendingOtpSentAt: Date.now(),
      });
      setEmail(cleanEmail);
      setOtpStep('code');
      setOtpCode('');
      setNotice(`Code sent to ${cleanEmail}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send code');
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp() {
    if (otpCode.length !== 6) return;
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const res = await spreeApi.verifyOtp({
        email: email.trim().toLowerCase(),
        otp: otpCode,
        fullName: fullName.trim() || undefined,
      });
      await saveStoredSession({
        userId: res.account.userId,
        authToken: res.token,
        authSession: res.sessionCookie,
        pendingOtpEmail: '',
        pendingOtpName: '',
        pendingOtpSentAt: 0,
      });
      setUserId(res.account.userId);
      setAccount(res.account);
      void saveCachedSnapshot(res.account.userId, {
        account: res.account,
        ngnPerUsdRate,
      });
      setOtpStep('email');
      setOtpCode('');
      setTab(res.account.availableBalanceUsd > 0 ? 'shop' : 'add');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid code');
    } finally {
      setLoading(false);
    }
  }

  async function handleSignOut() {
    setUserId('');
    setAccount(null);
    setFundings([]);
    setTransfers([]);
    setOtpStep('email');
    setOtpCode('');
    setNotice(null);
    setError(null);
    await Promise.all([
      saveStoredSession({ userId: '', authToken: '', authSession: '' }),
      clearCachedSnapshot(),
    ]);
  }

  function completeOnboarding() {
    setShowOnboarding(false);
    void saveStoredSession({ onboardingDone: true });
  }

  async function copyDepositAddress() {
    if (!account) return;
    await Clipboard.setStringAsync(account.depositWalletAddress);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => null);
    setCopiedAddr(true);
    setTimeout(() => setCopiedAddr(false), 1800);
  }

  function openStore(url: string) {
    const trimmed = url.trim();
    if (!trimmed) return;
    const normalized = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : trimmed.includes('.')
        ? `https://${trimmed}`
        : `https://www.google.com/search?q=${encodeURIComponent(trimmed)}`;
    setBrowserUrl(normalized);
    setBrowserOpen(true);
  }

  const availableNgn = Math.round((account?.availableBalanceUsd ?? 0) * ngnPerUsdRate);

  const activityItems = [
    ...transfers.map((t) => ({
      kind: 'transfer' as const,
      id: t.id,
      ts: Date.parse(t.createdAt) || 0,
      transfer: t,
    })),
    ...fundings.map((f) => ({
      kind: 'funding' as const,
      id: f.id,
      ts: Date.parse(f.createdAt) || 0,
      funding: f,
    })),
  ].sort((a, b) => b.ts - a.ts);

  if (booting) {
    return (
      <SafeAreaView style={styles.safe}>
        <StatusBar style="light" />
        <View style={styles.bootCenter}>
          <SpreeMark size={48} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="light" />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        {!userId ? (
          /* BRANDED SIGN-IN SCREEN (Same flow as Chrome Extension) */
          <ScrollView contentContainerStyle={styles.authScroll} keyboardShouldPersistTaps="handled">
            <View style={styles.authHero}>
              <View style={styles.authHeroRow}>
                <SpreeMark size={38} />
                <SpreeWordmark size="lg" />
              </View>
              <Text style={styles.authTitle}>
                Shop your favorite Nigerian platforms with crypto.
              </Text>
              <Text style={styles.authSub}>
                Pay any online Naira bank-transfer checkout in one tap from your Solana balance.
              </Text>
            </View>

            {error && (
              <View style={styles.errBox}>
                <Text style={styles.errText}>{error}</Text>
              </View>
            )}
            {notice && (
              <View style={styles.noticeBox}>
                <Text style={styles.noticeText}>{notice}</Text>
              </View>
            )}

            {otpStep === 'email' ? (
              <View style={styles.authCard}>
                <Text style={styles.fieldLabel}>Full name (new accounts)</Text>
                <TextInput
                  value={fullName}
                  onChangeText={setFullName}
                  placeholder="Chidi Okafor"
                  placeholderTextColor="#52525B"
                  autoComplete="name"
                  style={styles.input}
                />

                <Text style={styles.fieldLabel}>Email address</Text>
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  placeholder="you@example.com"
                  placeholderTextColor="#52525B"
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="email"
                  keyboardType="email-address"
                  returnKeyType="done"
                  onSubmitEditing={() => void handleSendOtp()}
                  style={styles.input}
                />

                <TouchableOpacity
                  onPress={() => void handleSendOtp()}
                  disabled={loading}
                  style={[styles.primaryBtn, loading && styles.btnDisabled]}
                  activeOpacity={0.85}
                >
                  {loading ? (
                    <ActivityIndicator size="small" color="#09090B" />
                  ) : (
                    <>
                      <Text style={styles.primaryBtnText}>Continue with Email</Text>
                      <ArrowRight size={17} color="#09090B" />
                    </>
                  )}
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.authCard}>
                <Text style={styles.fieldLabel}>6-digit code sent to {email}</Text>
                <TextInput
                  value={otpCode}
                  onChangeText={(txt) => setOtpCode(txt.replace(/\D/g, '').slice(0, 6))}
                  placeholder="123456"
                  placeholderTextColor="#52525B"
                  keyboardType="number-pad"
                  textContentType="oneTimeCode"
                  autoComplete="one-time-code"
                  maxLength={6}
                  style={[styles.input, styles.otpInput]}
                />

                <TouchableOpacity
                  onPress={() => void handleVerifyOtp()}
                  disabled={loading || otpCode.length !== 6}
                  style={[
                    styles.primaryBtn,
                    (loading || otpCode.length !== 6) && styles.btnDisabled,
                  ]}
                  activeOpacity={0.85}
                >
                  {loading ? (
                    <ActivityIndicator size="small" color="#09090B" />
                  ) : (
                    <Text style={styles.primaryBtnText}>Verify & Sign In</Text>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => {
                    setOtpStep('email');
                    setOtpCode('');
                    setNotice(null);
                    void saveStoredSession({ pendingOtpSentAt: 0 });
                  }}
                  style={styles.linkBtn}
                >
                  <Text style={styles.linkBtnText}>Use a different email</Text>
                </TouchableOpacity>
              </View>
            )}

            <FooterBar />
          </ScrollView>
        ) : showOnboarding ? (
          <View style={styles.padRoot}>
            <OnboardingSlides onFinish={completeOnboarding} />
          </View>
        ) : (
          /* SIMPLIFIED MAIN APP (Exact same structure & 3 tabs as Chrome Extension) */
          <ScrollView
            contentContainerStyle={styles.mainScroll}
            keyboardShouldPersistTaps="handled"
            refreshControl={
              <RefreshControl
                refreshing={loading}
                onRefresh={() => void refreshAll(userId)}
                tintColor="#B8FF57"
              />
            }
          >
            {/* Header */}
            <View style={styles.header}>
              <View style={styles.brandRow}>
                <SpreeMark size={32} />
                <SpreeWordmark size="lg" />
              </View>
              <View style={styles.headerActions}>
                <TouchableOpacity
                  onPress={() => setShowOnboarding(true)}
                  style={styles.headerIconBtn}
                  activeOpacity={0.7}
                >
                  <HelpCircle size={16} color="#D4D4D8" />
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => void refreshAll(userId)}
                  style={styles.headerIconBtn}
                  activeOpacity={0.7}
                >
                  <RefreshCw size={15} color="#D4D4D8" />
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => void handleSignOut()}
                  style={styles.headerIconBtn}
                  activeOpacity={0.7}
                >
                  <LogOut size={15} color="#A1A1AA" />
                </TouchableOpacity>
              </View>
            </View>

            {error && (
              <View style={styles.errBox}>
                <Text style={styles.errText}>{error}</Text>
              </View>
            )}
            {notice && (
              <View style={styles.noticeBox}>
                <Text style={styles.noticeText}>{notice}</Text>
              </View>
            )}

            {/* Balance Card with NGN / USDC Switcher + 3 Tabs */}
            <View style={styles.balanceCard}>
              <View style={styles.balanceMetaRow}>
                {account ? (
                  <Text style={styles.userName} numberOfLines={1}>
                    {account.fullName}
                  </Text>
                ) : (
                  <View style={styles.nameSkeleton} />
                )}
                <Text style={styles.rateText}>₦{ngnPerUsdRate.toLocaleString()}/$1</Text>
              </View>

              <View style={styles.balanceMainRow}>
                {account === null ? (
                  <View style={styles.balanceSkeleton} />
                ) : balanceUnit === 'NGN' ? (
                  <Text style={styles.balanceAmount}>
                    <Text style={styles.balanceAccent}>₦</Text>
                    {availableNgn.toLocaleString()}
                  </Text>
                ) : (
                  <Text style={styles.balanceAmount}>
                    {account.availableBalanceUsd.toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}{' '}
                    <Text style={styles.balanceUnitText}>USDC</Text>
                  </Text>
                )}

                <View style={styles.unitToggle}>
                  {(['NGN', 'USDC'] as const).map((unit) => {
                    const active = balanceUnit === unit;
                    return (
                      <TouchableOpacity
                        key={unit}
                        onPress={() => {
                          setBalanceUnit(unit);
                          void saveStoredSession({ balanceUnit: unit });
                        }}
                        style={[styles.unitBtn, active && styles.unitBtnActive]}
                        activeOpacity={0.75}
                      >
                        <Text style={[styles.unitBtnText, active && styles.unitBtnTextActive]}>
                          {unit}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {(account?.reservedBalanceUsd ?? 0) > 0 && (
                <Text style={styles.pendingText}>
                  {balanceUnit === 'NGN'
                    ? `₦${Math.round(account!.reservedBalanceUsd * ngnPerUsdRate).toLocaleString()} pending`
                    : `${account!.reservedBalanceUsd.toFixed(2)} USDC pending`}
                </Text>
              )}

              {/* 3 Minimal Tabs */}
              <View style={styles.tabRow}>
                {[
                  { key: 'shop' as const, label: 'Shop', Icon: ShoppingBag },
                  { key: 'add' as const, label: 'Add', Icon: ArrowDownLeft },
                  { key: 'activity' as const, label: 'Activity', Icon: History },
                ].map(({ key, label, Icon }) => {
                  const active = tab === key;
                  return (
                    <TouchableOpacity
                      key={key}
                      onPress={() => setTab(key)}
                      style={[styles.tabBtn, active && styles.tabBtnActive]}
                      activeOpacity={0.8}
                    >
                      <Icon size={15} color={active ? '#09090B' : '#D4D4D8'} />
                      <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>
                        {label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* TAB 1: SHOP (Built-in Browser Launcher, zero manual account pasting) */}
            {tab === 'shop' && (
              <View style={styles.section}>
                <View style={styles.urlLaunchRow}>
                  <View style={styles.urlLaunchBox}>
                    <Globe size={15} color="#71717A" />
                    <TextInput
                      value={storeInput}
                      onChangeText={setStoreInput}
                      placeholder="Open any store URL (e.g. jumia.com.ng)"
                      placeholderTextColor="#52525B"
                      autoCapitalize="none"
                      autoCorrect={false}
                      keyboardType="url"
                      returnKeyType="go"
                      onSubmitEditing={() => openStore(storeInput)}
                      style={styles.urlLaunchInput}
                    />
                  </View>
                  <TouchableOpacity
                    onPress={() => openStore(storeInput || 'https://spendingspree.xyz/demo')}
                    style={styles.goBtn}
                    activeOpacity={0.85}
                  >
                    <ArrowRight size={17} color="#09090B" />
                  </TouchableOpacity>
                </View>

                <Text style={styles.sectionHint}>
                  Pick a store below. At payment, choose Bank Transfer and tap Pay with SPREE.
                </Text>

                <View style={styles.storeGrid}>
                  {FEATURED_STORES.map((store) => (
                    <TouchableOpacity
                      key={store.name}
                      onPress={() => openStore(store.url)}
                      style={styles.storeCard}
                      activeOpacity={0.78}
                    >
                      <Text style={styles.storeName}>{store.name}</Text>
                      <Text style={styles.storeTag}>{store.tag}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            )}

            {/* TAB 2: ADD FUNDS (Permanent Solana Address + QR) */}
            {tab === 'add' && account && (
              <View style={styles.addCard}>
                <View style={styles.addHeader}>
                  <Text style={styles.addTitle}>Solana Deposit Address</Text>
                  <View style={styles.assetBadge}>
                    <Text style={styles.assetBadgeText}>USDC · USDT · SOL</Text>
                  </View>
                </View>

                <View style={styles.qrFrame}>
                  <QRCode
                    value={account.depositWalletAddress}
                    size={164}
                    backgroundColor="#FFFFFF"
                    color="#09090B"
                  />
                </View>

                <TouchableOpacity
                  onPress={() => void copyDepositAddress()}
                  style={styles.addrBox}
                  activeOpacity={0.8}
                >
                  <Text style={styles.addrText} numberOfLines={2}>
                    {account.depositWalletAddress}
                  </Text>
                  <View style={styles.copyChip}>
                    {copiedAddr ? (
                      <Check size={14} color="#09090B" />
                    ) : (
                      <Copy size={14} color="#09090B" />
                    )}
                    <Text style={styles.copyChipText}>{copiedAddr ? 'Copied' : 'Copy'}</Text>
                  </View>
                </TouchableOpacity>

                <Text style={styles.addNote}>
                  Send USDC, USDT, or SOL on Solana from any wallet or exchange. Credited
                  automatically in seconds (1% deposit fee).
                </Text>
              </View>
            )}

            {/* TAB 3: CHRONOLOGICAL ACTIVITY FEED */}
            {tab === 'activity' && (
              <View style={styles.section}>
                {thenVsNow && (
                  <View style={styles.thenBox}>
                    <View style={styles.thenHeader}>
                      <Text style={styles.thenTitle}>SOL Then vs Now</Text>
                      <TouchableOpacity onPress={() => setThenVsNow(null)}>
                        <Text style={styles.thenClose}>Close</Text>
                      </TouchableOpacity>
                    </View>
                    <Text style={styles.thenBody}>{thenVsNow.plainEnglishSummary}</Text>
                  </View>
                )}

                {activityItems.length === 0 ? (
                  <View style={styles.emptyCard}>
                    <Text style={styles.emptyText}>No activity yet</Text>
                  </View>
                ) : (
                  activityItems.map((item) => {
                    if (item.kind === 'transfer') {
                      const t = item.transfer;
                      const badge = formatStatus(t.status);
                      const timeLabel = formatActivityTime(t.createdAt);
                      return (
                        <View key={t.id} style={styles.activityCard}>
                          <View style={styles.activityTop}>
                            <View style={styles.activityLeft}>
                              <Text style={styles.activityTitle} numberOfLines={1}>
                                {t.merchantName}
                              </Text>
                              {Boolean(timeLabel) && (
                                <Text style={styles.activityTime}>{timeLabel}</Text>
                              )}
                            </View>
                            <Text style={styles.activityDebit}>
                              ₦{t.ngnAmount.toLocaleString()}
                            </Text>
                          </View>

                          <View style={styles.activityBottom}>
                            <TouchableOpacity
                              onPress={() =>
                                void spreeApi
                                  .getThenVsNow(t.id)
                                  .then(setThenVsNow)
                                  .catch(() => null)
                              }
                            >
                              <Text style={styles.solLink}>SOL value →</Text>
                            </TouchableOpacity>
                            <View style={[styles.statusBadge, { backgroundColor: badge.bg }]}>
                              <Text style={[styles.statusBadgeText, { color: badge.fg }]}>
                                {badge.label}
                              </Text>
                            </View>
                          </View>
                        </View>
                      );
                    }

                    const f = item.funding;
                    const timeLabel = formatActivityTime(f.createdAt);
                    return (
                      <View key={f.id} style={styles.activityCard}>
                        <View style={styles.activityTop}>
                          <View style={styles.activityLeft}>
                            <Text style={styles.activityTitle}>Added {f.asset}</Text>
                            <View style={styles.fundingMeta}>
                              {Boolean(timeLabel) && (
                                <Text style={styles.activityTime}>{timeLabel} · </Text>
                              )}
                              <TouchableOpacity
                                onPress={() => void Linking.openURL(f.explorerUrl)}
                                style={styles.receiptLink}
                              >
                                <Text style={styles.receiptLinkText}>Receipt</Text>
                                <ExternalLink size={11} color="#A1A1AA" />
                              </TouchableOpacity>
                            </View>
                          </View>
                          <Text style={styles.activityCredit}>
                            +₦{Math.round(f.netFundingUsd * ngnPerUsdRate).toLocaleString()}
                          </Text>
                        </View>
                      </View>
                    );
                  })
                )}
              </View>
            )}

            <FooterBar />
          </ScrollView>
        )}
      </KeyboardAvoidingView>

      {/* Built-in Shop Browser Modal */}
      <ShopBrowserModal
        visible={browserOpen}
        initialUrl={browserUrl}
        userId={userId}
        account={account}
        banks={banks}
        ngnPerUsdRate={ngnPerUsdRate}
        onClose={() => setBrowserOpen(false)}
        onGoToAdd={() => setTab('add')}
        onPaymentSuccess={(updatedAccount) => {
          setAccount(updatedAccount);
          void saveCachedSnapshot(updatedAccount.userId, { account: updatedAccount });
          void refreshAll(updatedAccount.userId);
        }}
      />
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <SpreeMobileApp />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#09090B',
  },
  flex: {
    flex: 1,
  },
  bootCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  padRoot: {
    flex: 1,
    padding: 18,
  },
  authScroll: {
    flexGrow: 1,
    padding: 20,
    justifyContent: 'space-between',
    gap: 16,
  },
  authHero: {
    marginTop: 12,
    gap: 10,
  },
  authHeroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 8,
  },
  authTitle: {
    fontSize: 26,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.6,
    lineHeight: 32,
  },
  authSub: {
    fontSize: 14,
    color: '#A1A1AA',
    lineHeight: 20,
  },
  authCard: {
    borderRadius: 24,
    backgroundColor: '#121216',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.09)',
    padding: 18,
    gap: 10,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#A1A1AA',
  },
  input: {
    height: 48,
    borderRadius: 14,
    backgroundColor: '#09090B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    paddingHorizontal: 14,
    color: '#FFFFFF',
    fontSize: 15,
    marginBottom: 4,
  },
  otpInput: {
    textAlign: 'center',
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: 10,
  },
  primaryBtn: {
    marginTop: 6,
    height: 50,
    borderRadius: 16,
    backgroundColor: '#B8FF57',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  btnDisabled: {
    opacity: 0.55,
  },
  primaryBtnText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#09090B',
  },
  linkBtn: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  linkBtnText: {
    fontSize: 13,
    color: '#A1A1AA',
  },
  mainScroll: {
    flexGrow: 1,
    padding: 16,
    gap: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerActions: {
    flexDirection: 'row',
    gap: 8,
  },
  headerIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  errBox: {
    borderRadius: 14,
    backgroundColor: 'rgba(239,68,68,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(239,68,68,0.3)',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  errText: {
    fontSize: 12,
    color: '#FCA5A5',
  },
  noticeBox: {
    borderRadius: 14,
    backgroundColor: 'rgba(184,255,87,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(184,255,87,0.28)',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  noticeText: {
    fontSize: 12,
    color: '#E4FFA8',
  },
  balanceCard: {
    borderRadius: 26,
    backgroundColor: '#121216',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.09)',
    padding: 18,
  },
  balanceMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  userName: {
    fontSize: 12,
    color: '#A1A1AA',
    maxWidth: 180,
  },
  nameSkeleton: {
    width: 100,
    height: 12,
    borderRadius: 6,
    backgroundColor: 'rgba(255,255,255,0.09)',
  },
  rateText: {
    fontSize: 11,
    color: '#A1A1AA',
    fontWeight: '600',
  },
  balanceMainRow: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  balanceSkeleton: {
    width: 150,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.09)',
  },
  balanceAmount: {
    fontSize: 34,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -1,
  },
  balanceAccent: {
    color: '#B8FF57',
  },
  balanceUnitText: {
    fontSize: 15,
    fontWeight: '900',
    color: '#B8FF57',
  },
  unitToggle: {
    flexDirection: 'row',
    borderRadius: 999,
    backgroundColor: '#09090B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    padding: 3,
  },
  unitBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  unitBtnActive: {
    backgroundColor: '#B8FF57',
  },
  unitBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#A1A1AA',
  },
  unitBtnTextActive: {
    color: '#09090B',
  },
  pendingText: {
    marginTop: 6,
    fontSize: 12,
    color: '#FCD34D',
  },
  tabRow: {
    marginTop: 16,
    flexDirection: 'row',
    gap: 8,
  },
  tabBtn: {
    flex: 1,
    height: 40,
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.05)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  tabBtnActive: {
    backgroundColor: '#B8FF57',
  },
  tabLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#D4D4D8',
  },
  tabLabelActive: {
    color: '#09090B',
  },
  section: {
    gap: 10,
  },
  urlLaunchRow: {
    flexDirection: 'row',
    gap: 8,
  },
  urlLaunchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 46,
    borderRadius: 14,
    backgroundColor: '#121216',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.09)',
    paddingHorizontal: 12,
  },
  urlLaunchInput: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 13,
  },
  goBtn: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: '#B8FF57',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionHint: {
    fontSize: 12,
    color: '#A1A1AA',
    lineHeight: 18,
  },
  storeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  storeCard: {
    width: '48%',
    borderRadius: 18,
    backgroundColor: '#121216',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    padding: 14,
    gap: 3,
  },
  storeName: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  storeTag: {
    fontSize: 11,
    color: '#B8FF57',
    fontWeight: '600',
  },
  addCard: {
    borderRadius: 24,
    backgroundColor: '#121216',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    padding: 18,
    alignItems: 'center',
    gap: 14,
  },
  addHeader: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  addTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  assetBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(184,255,87,0.12)',
  },
  assetBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#B8FF57',
  },
  qrFrame: {
    padding: 14,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
  },
  addrBox: {
    width: '100%',
    borderRadius: 16,
    backgroundColor: '#09090B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.09)',
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  addrText: {
    flex: 1,
    color: '#E4E4E7',
    fontSize: 11,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  copyChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#B8FF57',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  copyChipText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#09090B',
  },
  addNote: {
    fontSize: 12,
    color: '#A1A1AA',
    textAlign: 'center',
    lineHeight: 18,
  },
  thenBox: {
    borderRadius: 18,
    backgroundColor: 'rgba(184,255,87,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(184,255,87,0.28)',
    padding: 12,
    gap: 6,
  },
  thenHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  thenTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#B8FF57',
  },
  thenClose: {
    fontSize: 12,
    color: '#D4D4D8',
    textDecorationLine: 'underline',
  },
  thenBody: {
    fontSize: 12,
    color: '#E4E4E7',
    lineHeight: 18,
  },
  emptyCard: {
    borderRadius: 22,
    backgroundColor: '#121216',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    padding: 32,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 13,
    color: '#71717A',
  },
  activityCard: {
    borderRadius: 18,
    backgroundColor: '#121216',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.07)',
    padding: 14,
    gap: 8,
  },
  activityTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  activityLeft: {
    flex: 1,
    gap: 2,
  },
  activityTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  activityTime: {
    fontSize: 11,
    color: '#71717A',
  },
  activityDebit: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  activityCredit: {
    fontSize: 15,
    fontWeight: '800',
    color: '#B8FF57',
  },
  activityBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  solLink: {
    fontSize: 12,
    fontWeight: '600',
    color: '#B8FF57',
  },
  statusBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  fundingMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  receiptLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  receiptLinkText: {
    fontSize: 11,
    color: '#A1A1AA',
  },
});
