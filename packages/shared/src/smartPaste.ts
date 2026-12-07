import type { NigerianBank } from './index.js';

export interface SmartPasteResult {
  accountNumber: string | null;
  ngnAmount: number | null;
  bankCode: string | null;
  bankName: string | null;
  narration: string | null;
}

const BANK_ALIAS_KEYWORDS: Array<{ match: RegExp; canonical: RegExp }> = [
  { match: /\b(?:gtb|gtbank|gt\s*bank|guaranty\s*trust)\b/i, canonical: /guaranty trust/i },
  { match: /\b(?:opay|paycom)\b/i, canonical: /\bopay\b|paycom/i },
  { match: /\b(?:moniepoint|monnify)\b/i, canonical: /moniepoint/i },
  { match: /\bpalmpay\b/i, canonical: /palmpay/i },
  { match: /\bkuda\b/i, canonical: /\bkuda\b/i },
  { match: /\b(?:uba|united\s*bank)\b/i, canonical: /united bank for africa/i },
  { match: /\b(?:fbn|first\s*bank|firstbank)\b/i, canonical: /first bank/i },
  { match: /\baccess\b/i, canonical: /access bank/i },
  { match: /\bzenith\b/i, canonical: /zenith/i },
  { match: /\bwema|alat\b/i, canonical: /wema/i },
  { match: /\bprovidus\b/i, canonical: /providus/i },
  { match: /\bsterling\b/i, canonical: /sterling/i },
  { match: /\bfidelity\b/i, canonical: /fidelity/i },
  { match: /\bfcmb\b/i, canonical: /fcmb|first city monument/i },
  { match: /\becobank\b/i, canonical: /ecobank/i },
  { match: /\bpaystack[\s-]*titan|titan\b/i, canonical: /titan|paystack/i },
  { match: /\bsafe\s*haven\b/i, canonical: /safe\s*haven/i },
  { match: /\bglobus\b/i, canonical: /globus/i },
  { match: /\bnomba\b/i, canonical: /nomba/i },
];

/**
 * Parses messy Nigerian WhatsApp / Instagram / POS payment texts such as:
 *   "Send 18,500 to 8123456789 OPay - Buka Bistro"
 *   "GTBank 0123456789 ₦25,000 Amaka Ventures"
 *   "Pay 42.5k to 0045678912 Moniepoint"
 */
export function parseNigerianVendorText(raw: string, banks: NigerianBank[]): SmartPasteResult {
  const text = raw.trim();
  if (!text) {
    return { accountNumber: null, ngnAmount: null, bankCode: null, bankName: null, narration: null };
  }

  // 1) Extract 10-digit NUBAN account number
  const nubanMatches = text.match(/\b\d{10}\b/g) ?? [];
  const accountNumber =
    nubanMatches.find((n) => !/^234\d{7}$/.test(n)) ?? nubanMatches[0] ?? null;

  // Strip the 10-digit account number before searching for currency amounts
  const withoutAccount = accountNumber ? text.replace(accountNumber, ' ') : text;

  // 2) Extract Naira amount (supports ₦18,500 | NGN 18500 | N25,000 | 42.5k | 15000)
  let ngnAmount: number | null = null;
  const kMatch = withoutAccount.match(/(?:₦|NGN|N)?\s*(\d+(?:\.\d+)?)\s*k\b/i);
  if (kMatch?.[1]) {
    const val = Math.round(Number(kMatch[1]) * 1000);
    if (Number.isFinite(val) && val >= 100) ngnAmount = val;
  }

  if (ngnAmount === null) {
    const currencyMatch = withoutAccount.match(/(?:₦|NGN|\bN)\s*([\d,]+(?:\.\d{1,2})?)/i);
    if (currencyMatch?.[1]) {
      const val = Number(currencyMatch[1].replace(/,/g, ''));
      if (Number.isFinite(val) && val >= 50 && val <= 50_000_000) ngnAmount = val;
    }
  }

  if (ngnAmount === null) {
    const plainNums = withoutAccount.match(/\b\d[\d,]*(?:\.\d{1,2})?\b/g) ?? [];
    for (const token of plainNums) {
      const val = Number(token.replace(/,/g, ''));
      if (Number.isFinite(val) && val >= 100 && val <= 50_000_000) {
        ngnAmount = val;
        break;
      }
    }
  }

  // 3) Match Nigerian bank from live PAJ/Nomba directory using aliases first, then direct name scan
  let matchedBank: NigerianBank | null = null;
  for (const alias of BANK_ALIAS_KEYWORDS) {
    if (alias.match.test(text)) {
      const found = banks.find((b) => alias.canonical.test(b.name));
      if (found) {
        matchedBank = found;
        break;
      }
    }
  }

  if (!matchedBank) {
    const lower = text.toLowerCase();
    matchedBank =
      banks.find((b) => b.name.length >= 4 && lower.includes(b.name.toLowerCase())) ?? null;
  }

  // 4) Extract a clean short note / vendor hint if present (after dash or remaining words)
  let narration: string | null = null;
  const dashSplit = text.split(/[-\u2014\u2013]/);
  if (dashSplit.length >= 2) {
    const candidate = dashSplit[dashSplit.length - 1].trim();
    if (candidate.length >= 2 && candidate.length <= 60) {
      narration = candidate;
    }
  }

  return {
    accountNumber,
    ngnAmount,
    bankCode: matchedBank?.code ?? null,
    bankName: matchedBank?.name ?? null,
    narration,
  };
}
