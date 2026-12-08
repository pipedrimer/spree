/**
 * Injected into SPREE's built-in Shop Browser WebView (main frame + checkout iframes).
 * Mirrors the exact Nigerian bank-transfer checkout detection from the SPREE Chrome Extension
 * and posts detected checkout payloads to React Native via window.ReactNativeWebView.postMessage.
 */
export const INJECTED_CHECKOUT_DETECTOR_JS = `
(function() {
  if (window.__SPREE_MOBILE_DETECTOR__) return;
  window.__SPREE_MOBILE_DETECTOR__ = true;

  var KNOWN_BANKS = [
    { label: 'Paystack-Titan', patterns: [/paystack[\\s-]*titan/i, /titan[\\s-]*paystack/i, /titan trust/i] },
    { label: 'Wema Bank', patterns: [/\\bwema\\b/i, /\\balat\\b/i] },
    { label: 'Providus Bank', patterns: [/\\bprovidus\\b/i] },
    { label: '9Payment Service Bank', patterns: [/\\b9psb\\b/i, /9\\s*payment\\s*service/i, /9payment/i] },
    { label: 'SafeHaven MFB', patterns: [/safe\\s*haven/i] },
    { label: 'Globus Bank', patterns: [/\\bglobus\\b/i] },
    { label: 'VFD Microfinance Bank', patterns: [/\\bvfd\\b/i, /\\bvbank\\b/i] },
    { label: 'Parallex Bank', patterns: [/\\bparallex\\b/i] },
    { label: 'Sterling Bank', patterns: [/\\bsterling\\b/i] },
    { label: 'Moniepoint MFB', patterns: [/\\bmoniepoint\\b/i, /\\bmonnify\\b/i] },
    { label: 'OPay', patterns: [/\\bopay\\b/i, /\\bpaycom\\b/i] },
    { label: 'PalmPay', patterns: [/\\bpalmpay\\b/i] },
    { label: 'Kuda Bank', patterns: [/\\bkuda\\b/i] },
    { label: 'Guaranty Trust Bank', patterns: [/guaranty trust/i, /\\bgtbank\\b/i, /\\bgt\\s*bank\\b/i, /\\bgtb\\b/i, /\\bgtco\\b/i] },
    { label: 'Access Bank', patterns: [/\\baccess\\s*bank\\b/i] },
    { label: 'Zenith Bank', patterns: [/\\bzenith\\s*bank\\b/i] },
    { label: 'United Bank for Africa', patterns: [/\\buba\\b/i, /united bank for africa/i] },
    { label: 'First Bank of Nigeria', patterns: [/first\\s*bank/i] },
    { label: 'Fidelity Bank', patterns: [/\\bfidelity\\s*bank\\b/i] },
    { label: 'Stanbic IBTC Bank', patterns: [/stanbic/i] },
    { label: 'First City Monument Bank', patterns: [/\\bfcmb\\b/i, /first city monument/i] },
    { label: 'Polaris Bank', patterns: [/\\bpolaris\\b/i] },
    { label: 'Keystone Bank', patterns: [/\\bkeystone\\b/i] },
    { label: 'Union Bank of Nigeria', patterns: [/\\bunion\\s*bank\\b/i] },
    { label: 'Ecobank Nigeria', patterns: [/\\becobank\\b/i] },
    { label: 'Jaiz Bank', patterns: [/\\bjaiz\\b/i] },
    { label: 'Lotus Bank', patterns: [/\\blotus\\s*bank\\b/i] },
    { label: 'TAJBank', patterns: [/\\btaj\\s*bank\\b/i, /\\btajbank\\b/i] },
    { label: 'SunTrust Bank', patterns: [/sun\\s*trust/i] },
    { label: 'Optimus Bank', patterns: [/\\boptimus\\s*bank\\b/i] },
    { label: 'PremiumTrust Bank', patterns: [/premium\\s*trust/i] },
    { label: 'Signature Bank', patterns: [/signature\\s*bank/i] },
    { label: 'Paga', patterns: [/\\bpaga\\b/i] },
    { label: 'FairMoney MFB', patterns: [/fair\\s*money/i] },
    { label: 'Rubies MFB', patterns: [/\\brubies\\b/i] },
    { label: 'HopePSB', patterns: [/hope\\s*psb/i, /hope\\s*payment/i] },
    { label: 'MoMo PSB', patterns: [/\\bmomo\\s*psb\\b/i] },
    { label: 'SmartCash PSB', patterns: [/smart\\s*cash/i] },
    { label: 'Carbon', patterns: [/\\bcarbon\\s*(?:mfb|bank)?\\b/i] },
    { label: 'Nomba MFB', patterns: [/\\bnomba\\b/i] }
  ];

  function extractNgnAmount(text) {
    var patterns = [
      /(?:₦|NGN)\\s*([\\d,]+(?:\\.\\d{1,2})?)/i,
      /([\\d,]+(?:\\.\\d{1,2})?)\\s*NGN\\b/i,
      /(?:transfer|pay|amount|total)\\s*(?:exact|exactly)?\\s*(?:₦|NGN|N)?\\s*([\\d,]{3,}(?:\\.\\d{1,2})?)/i
    ];
    for (var i = 0; i < patterns.length; i++) {
      var m = text.match(patterns[i]);
      if (m && m[1]) {
        var val = Number(m[1].replace(/,/g, ''));
        if (isFinite(val) && val >= 50 && val <= 50000000) return val;
      }
    }
    return null;
  }

  function extractNuban(text) {
    var contextual = text.match(/(?:account\\s*(?:number|no\\.?)?|nuban|transfer\\s*to)[\\s:#-]{0,30}(\\d{10})\\b/i);
    if (contextual && contextual[1]) return contextual[1];
    var all = text.match(/\\b(\\d{10})\\b/g) || [];
    for (var i = 0; i < all.length; i++) {
      if (!/^(?:070|080|081|090|091|234)/.test(all[i])) return all[i];
    }
    return null;
  }

  function detect() {
    try {
      var node = document.querySelector('[data-spree-transfer-checkout]');
      if (node) {
        var amount = Number(node.getAttribute('data-spree-amount-ngn') || 0);
        var acct = (node.getAttribute('data-spree-account-number') || '').trim();
        var bankName = (node.getAttribute('data-spree-bank-name') || '').trim();
        var bankCode = (node.getAttribute('data-spree-bank-code') || bankName).trim();
        if (amount > 0 && /^\\d{10}$/.test(acct) && bankName) {
          return {
            merchantName: node.getAttribute('data-spree-merchant') || document.title || 'Merchant',
            merchantUrl: window.location.href,
            channel: node.getAttribute('data-spree-channel') || 'paystack',
            bankName: bankName,
            bankCode: bankCode,
            accountNumber: acct,
            ngnAmount: amount
          };
        }
      }

      var text = ((document.body && document.body.innerText) || '').slice(0, 12000);
      if (!text) return null;

      var host = (window.location.hostname || '').toLowerCase();
      var isKnownGateway =
        host.indexOf('paystack') !== -1 ||
        host.indexOf('flutterwave') !== -1 ||
        host.indexOf('ravepay') !== -1 ||
        host.indexOf('korapay') !== -1 ||
        host.indexOf('monnify') !== -1 ||
        host.indexOf('squadco') !== -1 ||
        host.indexOf('interswitch') !== -1 ||
        host.indexOf('quickteller') !== -1 ||
        host.indexOf('remita') !== -1 ||
        host.indexOf('opay') !== -1 ||
        host.indexOf('palmpay') !== -1 ||
        host.indexOf('seerbit') !== -1 ||
        host.indexOf('budpay') !== -1 ||
        host.indexOf('ercaspay') !== -1 ||
        host.indexOf('payaza') !== -1 ||
        host.indexOf('fincra') !== -1 ||
        host.indexOf('credocentral') !== -1 ||
        host.indexOf('hydrogenpay') !== -1 ||
        host.indexOf('alatpay') !== -1 ||
        host.indexOf('xpresspay') !== -1 ||
        host.indexOf('kongapay') !== -1 ||
        host.indexOf('jumiapay') !== -1 ||
        host.indexOf('mainstack') !== -1 ||
        host.indexOf('chowdeck') !== -1 ||
        host.indexOf('bumpa') !== -1 ||
        host.indexOf('selar') !== -1;

      var hasIntent = isKnownGateway ||
        /(?:bank\\s*transfer|pay\\s*with\\s*transfer|transfer\\s*exact|account\\s*number|i['’]?ve\\s*sent\\s*the\\s*money|i\\s*have\\s*made\\s*this\\s*bank\\s*transfer|i\\s*have\\s*paid|verify\\s*payment)/i.test(text);
      if (!hasIntent) return null;

      var accountNumber = extractNuban(text);
      var ngnAmount = extractNgnAmount(text);
      var matchedBank = null;
      for (var i = 0; i < KNOWN_BANKS.length; i++) {
        var pats = KNOWN_BANKS[i].patterns;
        for (var j = 0; j < pats.length; j++) {
          if (pats[j].test(text)) {
            matchedBank = KNOWN_BANKS[i];
            break;
          }
        }
        if (matchedBank) break;
      }

      if (!accountNumber || !ngnAmount || !matchedBank) return null;

      var channel = 'shop';
      if (host.indexOf('paystack') !== -1 || /paystack/i.test(text)) channel = 'paystack';
      else if (host.indexOf('flutterwave') !== -1 || host.indexOf('ravepay') !== -1 || /flutterwave/i.test(text)) channel = 'flutterwave';
      else if (host.indexOf('korapay') !== -1 || /korapay/i.test(text)) channel = 'korapay';
      else if (host.indexOf('monnify') !== -1 || /monnify/i.test(text)) channel = 'monnify';

      var merchantName =
        (document.title && !/paystack|flutterwave|korapay|checkout/i.test(document.title)
          ? document.title.slice(0, 48)
          : host.replace(/^(?:www\\.|checkout\\.|standard\\.)/, '')) || 'Merchant';

      return {
        merchantName: merchantName,
        merchantUrl: window.location.href,
        channel: channel,
        bankName: matchedBank.label,
        bankCode: matchedBank.label,
        accountNumber: accountNumber,
        ngnAmount: ngnAmount
      };
    } catch (e) {
      return null;
    }
  }

  var lastKey = '';
  function scan() {
    if (!window.ReactNativeWebView) return;
    var found = detect();
    var key = found ? (found.accountNumber + ':' + found.ngnAmount + ':' + found.bankName) : '';
    if (key === lastKey) return;
    lastKey = key;
    if (found) {
      window.ReactNativeWebView.postMessage(JSON.stringify({
        type: 'SPREE_CHECKOUT_DETECTED',
        payload: found
      }));
    } else if (window === window.top) {
      window.ReactNativeWebView.postMessage(JSON.stringify({
        type: 'SPREE_CHECKOUT_CLEARED'
      }));
    }
  }

  scan();
  setInterval(scan, 900);
  try {
    var obs = new MutationObserver(function() { scan(); });
    if (document.body) obs.observe(document.body, { childList: true, subtree: true });
  } catch (e) {}
})();
true;
`;

export const AUTO_CLICK_CONFIRM_JS = `
(function() {
  try {
    var explicit = document.querySelector('[data-spree-confirm-transfer="true"]');
    if (explicit) { explicit.click(); return true; }
    var re = /(?:i['’]?ve\\s*sent\\s*the\\s*money|i\\s*have\\s*sent\\s*the\\s*money|i\\s*have\\s*made\\s*this\\s*bank\\s*transfer|i['’]?ve\\s*made\\s*the\\s*transfer|i['’]?ve\\s*paid|i\\s*have\\s*paid|confirm\\s*transfer|confirm\\s*payment|verify\\s*payment|verify\\s*transfer|paid\\s*via\\s*transfer|completed\\s*transfer)/i;
    var nodes = document.querySelectorAll('button, a[role="button"], input[type="button"], input[type="submit"]');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      var label = (el.textContent || el.value || '').trim();
      if (re.test(label) && !el.disabled) {
        el.click();
        return true;
      }
    }
  } catch (e) {}
  return false;
})();
true;
`;
