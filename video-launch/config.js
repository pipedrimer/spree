// Centralized editable configuration for SPREE 30-Second Launch Video
window.SPREE_VIDEO_CONFIG = {
  fps: 30,
  duration: 30.0,
  bpm: 120,
  width: 1920,
  height: 1080,

  colors: {
    obsidian: '#09090B',
    surface: '#131317',
    surfaceLine: '#27272E',
    lime: '#B8FF57',
    white: '#FFFFFF',
    mutedDark: '#A1A1AA',
    lightStage: '#F4F6F9',
    lightInk: '#09090B',
    lightMuted: '#52525B',
  },

  // Exact scene boundaries summing to 30.00s (locked to 120 BPM = 0.50s beats)
  scenes: {
    s1_intro:     { start: 0.0,  end: 4.5  }, // Hook, flying 3D chips, SPREE + powered by SOLANA
    s2_montage:   { start: 4.5,  end: 9.0  }, // 3D angled screen wall + 4-beat macro anchor flash
    s3_fund:      { start: 9.0,  end: 14.5 }, // Bright stage flip: fund | [Real SPREE Add QR] | it
    s4_checkout:  { start: 14.5, end: 22.5 }, // Real Korapay + SPREE pill -> 1-tap drawer -> Paid + Credited
    s5_ecosystem: { start: 22.5, end: 26.0 }, // 3D orbital gateway & store ribbon around real SPREE popup
    s6_outro:     { start: 26.0, end: 30.0 }, // Clean 3-beat brand lockup + spendingspree.xyz CTA
  },

  copy: {
    introPre: 'introducing',
    introTagline: 'Spend crypto on Nigerian checkouts.',
    poweredBy: 'powered by',
    macroFlash: [
      { prefix: 'Skip the', focus: 'P2P wait.', suffix: 'Pay directly.' },
      { prefix: 'Zero', focus: 'wallet popups.', suffix: 'No seed phrases.' },
      { prefix: 'No more', focus: 'copy-pasting', suffix: '10-digit accounts.' },
      { prefix: 'Checkout in', focus: '1 tap.', suffix: 'Settled in Naira.' },
    ],
    fundLeft: 'fund',
    fundRight: 'it',
    fundSub: 'Send USDC, USDT, or SOL to your permanent Solana address. Credited in ~2s.',
    checkoutStages: [
      { left: 'pick', right: 'transfer', caption: 'Choose Bank Transfer on any Nigerian checkout. SPREE detects it automatically.' },
      { left: 'tap', right: 'pay', caption: 'Review the exact Naira total and 1% fee, then settle in one tap.' },
      { left: 'paid', right: 'instant', caption: 'Merchant confirms automatically and your receipt lands in your email.' },
    ],
    ribbonItems: [
      'Paystack', 'Flutterwave', 'Korapay', 'Monnify', 'Nomba',
      'Jumia', 'Chowdeck', 'Konga', 'Selar', 'Squad', 'Bumpa', 'OPay',
    ],
    outroHeadline: 'Shop with crypto. Settle in Naira.',
    outroCta: 'Add to Chrome',
    outroUrl: 'spendingspree.xyz',
  },

  assets: {
    storeCheckout: './assets/store_checkout.png',
    bankTransferPick: './assets/bank_transfer_pick.png',
    korapayPill: './assets/korapay_pill.png',
    closeupPill: './assets/closeup_pill.png',
    closeupDrawer: './assets/closeup_drawer_ready.png',
    closeupPaying: './assets/closeup_paying.png',
    closeupPaid: './assets/closeup_paid_both.png',
    merchantCredited: './assets/merchant_credited.png',
    popupAddQr: './assets/popup_add_qr_clean.png',
    popupCheckout: './assets/popup_checkout_ready.png',
    popupActivity: './assets/popup_activity_clean.png',
  },
};
