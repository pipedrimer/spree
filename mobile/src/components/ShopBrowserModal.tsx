import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import WebView, { WebViewMessageEvent } from 'react-native-webview';
import * as LocalAuthentication from 'expo-local-authentication';
import * as Haptics from 'expo-haptics';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Lock,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react-native';
import { spreeApi } from '../lib/api';
import { AUTO_CLICK_CONFIRM_JS, INJECTED_CHECKOUT_DETECTOR_JS } from '../lib/checkoutDetector';
import {
  BankAccountLookupResult,
  CheckoutQuoteResponse,
  DetectedCheckout,
  MIN_TRANSFER_NGN,
  NigerianBank,
  UserAccountSummary,
} from '../lib/types';
import { SpreeMark } from './SpreeBrand';

interface ShopBrowserModalProps {
  visible: boolean;
  initialUrl: string;
  userId: string;
  account: UserAccountSummary | null;
  banks: NigerianBank[];
  ngnPerUsdRate: number;
  onClose: () => void;
  onGoToAdd: () => void;
  onPaymentSuccess: (updatedAccount: UserAccountSummary) => void;
}

function normalizeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return 'https://spendingspree.xyz/demo';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.includes('.') && !trimmed.includes(' ')) return `https://${trimmed}`;
  return `https://www.google.com/search?q=${encodeURIComponent(trimmed)}`;
}

export function ShopBrowserModal({
  visible,
  initialUrl,
  userId,
  account,
  banks,
  ngnPerUsdRate,
  onClose,
  onGoToAdd,
  onPaymentSuccess,
}: ShopBrowserModalProps) {
  const webViewRef = useRef<WebView>(null);
  const [currentUrl, setCurrentUrl] = useState(initialUrl);
  const [urlDraft, setUrlDraft] = useState(initialUrl);
  const [canGoBack, setCanGoBack] = useState(false);
  const [canGoForward, setCanGoForward] = useState(false);
  const [pageLoading, setPageLoading] = useState(false);

  const [detected, setDetected] = useState<DetectedCheckout | null>(null);
  const [dismissedKey, setDismissedKey] = useState('');
  const [verifiedStore, setVerifiedStore] = useState<BankAccountLookupResult | null>(null);
  const [liveQuote, setLiveQuote] = useState<CheckoutQuoteResponse | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [paying, setPaying] = useState(false);
  const [paidStatus, setPaidStatus] = useState<'idle' | 'pending' | 'success'>('idle');
  const [payError, setPayError] = useState<string | null>(null);

  useEffect(() => {
    if (visible && initialUrl) {
      setCurrentUrl(initialUrl);
      setUrlDraft(initialUrl);
      setDetected(null);
      setDismissedKey('');
      setVerifiedStore(null);
      setLiveQuote(null);
      setPaidStatus('idle');
      setPayError(null);
    }
  }, [visible, initialUrl]);

  // Verify merchant bank account + fetch live quote whenever checkout is detected
  useEffect(() => {
    if (!detected) {
      setVerifiedStore(null);
      setLiveQuote(null);
      setPaidStatus('idle');
      setPayError(null);
      return;
    }

    let cancelled = false;
    setVerifying(true);
    setPayError(null);

    const matchedBank = banks.find(
      (b) =>
        b.name.toLowerCase().includes(detected.bankName.toLowerCase()) ||
        detected.bankName.toLowerCase().includes(b.name.toLowerCase())
    );
    const resolvedBankCode = matchedBank?.code || detected.bankCode;

    void Promise.all([
      spreeApi.getQuote(detected.ngnAmount),
      spreeApi.lookupAccount({
        accountNumber: detected.accountNumber,
        bankCode: resolvedBankCode,
        merchantHint: detected.merchantName,
      }),
    ])
      .then(([quote, lookup]) => {
        if (cancelled) return;
        setLiveQuote(quote);
        setVerifiedStore(lookup);
      })
      .catch((err) => {
        if (cancelled) return;
        setPayError(err instanceof Error ? err.message : 'Could not verify merchant checkout');
      })
      .finally(() => {
        if (!cancelled) setVerifying(false);
      });

    return () => {
      cancelled = true;
    };
  }, [detected, banks]);

  function handleWebMessage(event: WebViewMessageEvent) {
    try {
      const msg = JSON.parse(event.nativeEvent.data) as {
        type?: string;
        payload?: DetectedCheckout;
      };
      if (msg.type === 'SPREE_CHECKOUT_DETECTED' && msg.payload) {
        const key = `${msg.payload.accountNumber}:${msg.payload.ngnAmount}:${msg.payload.bankName}`;
        if (key === dismissedKey) return;
        setDetected(msg.payload);
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => null);
      } else if (msg.type === 'SPREE_CHECKOUT_CLEARED') {
        if (!paying && paidStatus === 'idle') {
          setDetected(null);
        }
      }
    } catch {
      // ignore non-SPREE web messages
    }
  }

  async function confirmBiometric(): Promise<boolean> {
    if (Platform.OS === 'web') return true;
    try {
      const hasHardware = await LocalAuthentication.hasHardwareAsync();
      const enrolled = hasHardware && (await LocalAuthentication.isEnrolledAsync());
      if (!enrolled) return true;
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: `Pay ₦${detected?.ngnAmount.toLocaleString() ?? ''} with SPREE`,
        cancelLabel: 'Cancel',
        fallbackLabel: 'Use passcode',
      });
      return result.success;
    } catch {
      return true;
    }
  }

  async function handlePayNow() {
    if (!detected || !verifiedStore || !userId || paying) return;
    setPayError(null);

    const authed = await confirmBiometric();
    if (!authed) {
      setPayError('Authentication cancelled');
      return;
    }

    setPaying(true);
    try {
      const res = await spreeApi.sendTransfer({
        userId,
        merchantName: detected.merchantName || verifiedStore.accountName,
        merchantUrl: detected.merchantUrl,
        channel: detected.channel || 'paystack',
        bankCode: verifiedStore.bankCode,
        accountNumber: verifiedStore.accountNumber,
        ngnAmount: detected.ngnAmount,
        narration: `Spree · ${detected.merchantName || verifiedStore.accountName}`,
      });

      onPaymentSuccess(res.account);

      if (res.transfer.status === 'TRANSFER_SUCCESS') {
        setPaidStatus('success');
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => null);
        webViewRef.current?.injectJavaScript(AUTO_CLICK_CONFIRM_JS);
      } else if (res.transfer.status === 'TRANSFER_PENDING') {
        setPaidStatus('pending');
        webViewRef.current?.injectJavaScript(AUTO_CLICK_CONFIRM_JS);
        // Poll up to 20s for settlement confirmation
        for (let i = 0; i < 10; i++) {
          await new Promise((r) => setTimeout(r, 2000));
          const check = await spreeApi.getTransfer(res.transfer.id).catch(() => null);
          if (check?.transfer.status === 'TRANSFER_SUCCESS') {
            setPaidStatus('success');
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
              () => null
            );
            break;
          }
          if (
            check?.transfer.status === 'TRANSFER_FAILED' ||
            check?.transfer.status === 'TRANSFER_REFUNDED'
          ) {
            setPaidStatus('idle');
            setPayError(check.transfer.failureReason || 'Transfer refunded to your balance');
            break;
          }
        }
      } else {
        setPayError(res.transfer.failureReason || res.message || 'Payment failed');
      }
    } catch (err) {
      setPayError(err instanceof Error ? err.message : 'Payment failed');
    } finally {
      setPaying(false);
    }
  }

  const availableNgn = Math.round((account?.availableBalanceUsd ?? 0) * ngnPerUsdRate);
  const feeNgn = detected
    ? Math.round(liveQuote?.feeNgn ?? Math.max(1, detected.ngnAmount * 0.01))
    : 0;
  const totalNgn = detected ? Math.round(liveQuote?.totalNgnWithFee ?? detected.ngnAmount + feeNgn) : 0;
  const totalUsd = liveQuote?.totalUsdWithFee ?? (ngnPerUsdRate > 0 ? totalNgn / ngnPerUsdRate : 0);
  const belowMin = detected !== null && detected.ngnAmount < MIN_TRANSFER_NGN;
  const lowBalance =
    detected !== null &&
    account !== null &&
    ((liveQuote !== null && liveQuote.totalUsdWithFee > account.availableBalanceUsd) ||
      totalNgn > availableNgn);

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <SafeAreaView style={styles.safe}>
        {/* Top Browser Bar */}
        <View style={styles.topBar}>
          <TouchableOpacity onPress={onClose} style={styles.iconBtn} activeOpacity={0.7}>
            <X size={18} color="#E4E4E7" />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => webViewRef.current?.goBack()}
            disabled={!canGoBack}
            style={[styles.iconBtn, !canGoBack && styles.iconDisabled]}
            activeOpacity={0.7}
          >
            <ArrowLeft size={16} color="#E4E4E7" />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => webViewRef.current?.goForward()}
            disabled={!canGoForward}
            style={[styles.iconBtn, !canGoForward && styles.iconDisabled]}
            activeOpacity={0.7}
          >
            <ArrowRight size={16} color="#E4E4E7" />
          </TouchableOpacity>

          <View style={styles.urlBox}>
            <Lock size={11} color="#71717A" />
            <TextInput
              value={urlDraft}
              onChangeText={setUrlDraft}
              onSubmitEditing={() => {
                const next = normalizeUrl(urlDraft);
                setCurrentUrl(next);
                setUrlDraft(next);
              }}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              returnKeyType="go"
              placeholder="Enter store URL"
              placeholderTextColor="#71717A"
              style={styles.urlInput}
            />
          </View>

          <TouchableOpacity
            onPress={() => webViewRef.current?.reload()}
            style={styles.iconBtn}
            activeOpacity={0.7}
          >
            <RefreshCw size={15} color="#E4E4E7" />
          </TouchableOpacity>
        </View>

        {/* Live SPREE Status Strip */}
        <View style={styles.statusStrip}>
          <View style={styles.statusLeft}>
            <View style={styles.liveDot} />
            <Text style={styles.statusText}>
              SPREE active: choose Bank Transfer at checkout
            </Text>
          </View>
          <Text style={styles.balPill}>₦{availableNgn.toLocaleString()}</Text>
        </View>

        {/* WebView */}
        <View style={styles.webWrap}>
          <WebView
            ref={webViewRef}
            source={{ uri: currentUrl }}
            onMessage={handleWebMessage}
            injectedJavaScript={INJECTED_CHECKOUT_DETECTOR_JS}
            injectedJavaScriptForMainFrameOnly={false}
            javaScriptEnabled
            domStorageEnabled
            sharedCookiesEnabled
            thirdPartyCookiesEnabled
            allowsBackForwardNavigationGestures
            onNavigationStateChange={(nav) => {
              setCanGoBack(nav.canGoBack);
              setCanGoForward(nav.canGoForward);
              if (nav.url) setUrlDraft(nav.url);
              setPageLoading(nav.loading);
            }}
            style={styles.webView}
          />
          {pageLoading && (
            <View style={styles.loadingBar}>
              <View style={styles.loadingBarFill} />
            </View>
          )}
        </View>

        {/* Native Pay with SPREE Bottom Sheet (Auto-slides up on checkout detection) */}
        {detected && (
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <View style={styles.sheetBrand}>
                <SpreeMark size={24} />
                <View>
                  <Text style={styles.sheetTitle}>Checkout detected</Text>
                  <Text style={styles.sheetSub} numberOfLines={1}>
                    {verifiedStore?.accountName || detected.merchantName} · {detected.bankName}
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={() => {
                  setDismissedKey(
                    `${detected.accountNumber}:${detected.ngnAmount}:${detected.bankName}`
                  );
                  setDetected(null);
                }}
                style={styles.closeSheetBtn}
              >
                <X size={16} color="#A1A1AA" />
              </TouchableOpacity>
            </View>

            <View style={styles.amountBox}>
              <View style={styles.amountRow}>
                <Text style={styles.amountLabel}>Merchant receives</Text>
                <Text style={styles.amountMain}>₦{detected.ngnAmount.toLocaleString()}</Text>
              </View>
              <View style={styles.amountRow}>
                <Text style={styles.amountSubLabel}>SPREE fee (1%)</Text>
                <Text style={styles.amountSubVal}>+₦{feeNgn.toLocaleString()}</Text>
              </View>
              <View style={[styles.amountRow, styles.amountTotalRow]}>
                <Text style={styles.amountTotalLabel}>Total charge</Text>
                <Text style={styles.amountTotalVal}>
                  ₦{totalNgn.toLocaleString()} ({totalUsd.toFixed(2)} USDC)
                </Text>
              </View>
            </View>

            {payError && (
              <View style={styles.errBox}>
                <Text style={styles.errText}>{payError}</Text>
              </View>
            )}

            {paidStatus === 'success' ? (
              <View style={styles.paidBox}>
                <CheckCircle2 size={18} color="#B8FF57" />
                <Text style={styles.paidText}>
                  Paid ₦{detected.ngnAmount.toLocaleString()} to merchant
                </Text>
              </View>
            ) : paidStatus === 'pending' ? (
              <View style={styles.paidBox}>
                <ActivityIndicator size="small" color="#B8FF57" />
                <Text style={styles.paidText}>Settling transfer with merchant...</Text>
              </View>
            ) : lowBalance ? (
              <TouchableOpacity
                onPress={() => {
                  onClose();
                  onGoToAdd();
                }}
                style={styles.topUpBtn}
                activeOpacity={0.85}
              >
                <Text style={styles.topUpBtnText}>
                  Balance too low · Add USDC / USDT / SOL
                </Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                disabled={verifying || paying || belowMin || !verifiedStore}
                onPress={() => void handlePayNow()}
                style={[
                  styles.payBtn,
                  (verifying || paying || belowMin || !verifiedStore) && styles.payBtnDisabled,
                ]}
                activeOpacity={0.85}
              >
                {verifying || paying ? (
                  <ActivityIndicator size="small" color="#09090B" />
                ) : (
                  <ShieldCheck size={18} color="#09090B" />
                )}
                <Text style={styles.payBtnText}>
                  {belowMin
                    ? `Minimum checkout is ₦${MIN_TRANSFER_NGN.toLocaleString()}`
                    : verifying
                      ? 'Verifying merchant...'
                      : paying
                        ? 'Sending payment...'
                        : `Pay ₦${detected.ngnAmount.toLocaleString()} with SPREE`}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#09090B',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.05)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconDisabled: {
    opacity: 0.35,
  },
  urlBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#141418',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.09)',
    paddingHorizontal: 10,
  },
  urlInput: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 12,
    paddingVertical: 0,
  },
  statusStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: '#111115',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  statusLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#B8FF57',
  },
  statusText: {
    fontSize: 11,
    color: '#A1A1AA',
  },
  balPill: {
    fontSize: 11,
    fontWeight: '800',
    color: '#B8FF57',
    backgroundColor: 'rgba(184,255,87,0.12)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    overflow: 'hidden',
  },
  webWrap: {
    flex: 1,
    position: 'relative',
  },
  webView: {
    flex: 1,
    backgroundColor: '#09090B',
  },
  loadingBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 2,
    backgroundColor: 'rgba(184,255,87,0.2)',
  },
  loadingBarFill: {
    width: '65%',
    height: 2,
    backgroundColor: '#B8FF57',
  },
  sheet: {
    backgroundColor: '#121216',
    borderTopWidth: 1,
    borderTopColor: 'rgba(184,255,87,0.35)',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 16,
    gap: 12,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  sheetBrand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  sheetTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  sheetSub: {
    fontSize: 11,
    color: '#A1A1AA',
    marginTop: 1,
  },
  closeSheetBtn: {
    padding: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  amountBox: {
    borderRadius: 16,
    backgroundColor: '#09090B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    padding: 12,
    gap: 6,
  },
  amountRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  amountLabel: {
    fontSize: 12,
    color: '#A1A1AA',
  },
  amountMain: {
    fontSize: 18,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  amountSubLabel: {
    fontSize: 11,
    color: '#71717A',
  },
  amountSubVal: {
    fontSize: 11,
    color: '#D4D4D8',
    fontWeight: '600',
  },
  amountTotalRow: {
    marginTop: 4,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.08)',
  },
  amountTotalLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#E4E4E7',
  },
  amountTotalVal: {
    fontSize: 12,
    fontWeight: '800',
    color: '#B8FF57',
  },
  errBox: {
    borderRadius: 12,
    backgroundColor: 'rgba(239,68,68,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(239,68,68,0.3)',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  errText: {
    fontSize: 12,
    color: '#FCA5A5',
  },
  paidBox: {
    height: 48,
    borderRadius: 16,
    backgroundColor: 'rgba(184,255,87,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(184,255,87,0.35)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  paidText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#E4FFA8',
  },
  payBtn: {
    height: 50,
    borderRadius: 16,
    backgroundColor: '#B8FF57',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  payBtnDisabled: {
    opacity: 0.55,
  },
  payBtnText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#09090B',
  },
  topUpBtn: {
    height: 50,
    borderRadius: 16,
    backgroundColor: 'rgba(245,158,11,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(245,158,11,0.38)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topUpBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FDE68A',
  },
});
