const DEFAULT_API_URL =
  (import.meta.env.VITE_API_URL as string | undefined) ||
  'https://spree-api-production.up.railway.app';

function normalizeApiUrl(raw: unknown): string {
  const s = typeof raw === 'string' ? raw.trim() : '';
  if (!s || /^https?:\/\/(?:localhost|127\.0\.0\.1)/i.test(s)) {
    return DEFAULT_API_URL;
  }
  return s.replace(/\/+$/, '');
}

interface ApiBridgeMessage {
  type:
    | 'SPREE_API_FETCH'
    | 'SPREE_GET_SETTINGS'
    | 'SPREE_TRANSFER_DETECTED'
    | 'SPREE_START_GOOGLE_LOGIN';
  path?: string;
  method?: 'GET' | 'POST';
  body?: unknown;
  apiUrl?: string;
  state?: string;
}

chrome.runtime.onMessage.addListener((message: ApiBridgeMessage, sender, sendResponse) => {
  if (message.type === 'SPREE_TRANSFER_DETECTED') {
    if (sender.tab?.id !== undefined) {
      chrome.action.setBadgeText({ tabId: sender.tab.id, text: 'NGN' });
      chrome.action.setBadgeBackgroundColor({ tabId: sender.tab.id, color: '#09090B' });
    }
    sendResponse({ ok: true });
    return false;
  }

  if (message.type === 'SPREE_GET_SETTINGS') {
    chrome.storage.local.get(['apiUrl', 'userId', 'authToken', 'authSession']).then((res) => {
      const apiUrl = normalizeApiUrl(res.apiUrl);
      if (res.apiUrl && res.apiUrl !== apiUrl) {
        void chrome.storage.local.set({ apiUrl });
      }
      sendResponse({
        ok: true,
        data: {
          apiUrl,
          userId: (res.userId as string) || '',
          hasAuth: Boolean(res.authToken || res.authSession),
        },
      });
    });
    return true;
  }

  if (message.type === 'SPREE_START_GOOGLE_LOGIN' && message.state) {
    const apiUrl = normalizeApiUrl(message.apiUrl);
    const state = message.state;
    void chrome.tabs.create({
      url: `${apiUrl}/api/auth/google/start?state=${encodeURIComponent(state)}`,
    });

    let attempts = 0;
    const poll = setInterval(async () => {
      attempts += 1;
      if (attempts > 150) {
        clearInterval(poll);
        return;
      }
      try {
        const res = await fetch(
          `${apiUrl}/api/auth/google/poll?state=${encodeURIComponent(state)}`
        );
        const data = (await res.json().catch(() => ({}))) as {
          status?: string;
          account?: { userId: string };
          token?: string;
        };
        if (data.status === 'ready' && data.account?.userId && data.token) {
          clearInterval(poll);
          await chrome.storage.local.set({
            apiUrl,
            userId: data.account.userId,
            authToken: data.token,
            authSession: '',
          });
          chrome.action.setBadgeText({ text: 'OK' });
          chrome.action.setBadgeBackgroundColor({ color: '#B8FF57' });
          setTimeout(() => {
            chrome.action.setBadgeText({ text: '' });
          }, 3500);
        } else if (data.status === 'error') {
          clearInterval(poll);
        }
      } catch {
        // Keep polling while user completes Google sign-in
      }
    }, 1200);

    sendResponse({ ok: true });
    return false;
  }

  if (message.type === 'SPREE_API_FETCH' && message.path) {
    chrome.storage.local
      .get(['apiUrl', 'authToken', 'authSession'])
      .then(async (res) => {
        const apiUrl = normalizeApiUrl(res.apiUrl);
        if (res.apiUrl && res.apiUrl !== apiUrl) {
          void chrome.storage.local.set({ apiUrl });
        }
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (res.authToken) headers.Authorization = `Bearer ${res.authToken as string}`;
        if (res.authSession) headers['X-Spree-Session'] = res.authSession as string;

        const response = await fetch(`${apiUrl}${message.path}`, {
          method: message.method ?? 'GET',
          headers,
          body: message.body ? JSON.stringify(message.body) : undefined,
        });

        const refreshed = response.headers.get('X-Spree-Refreshed-Token');
        if (refreshed) {
          await chrome.storage.local.set({ authToken: refreshed });
        }

        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          sendResponse({
            ok: false,
            error: (data as { error?: string }).error || `HTTP ${response.status}`,
          });
          return;
        }
        sendResponse({ ok: true, data });
      })
      .catch((err) => {
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : 'Unable to reach Spree API',
        });
      });
    return true;
  }

  return false;
});
