import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { ArrowRight, ChevronLeft } from 'lucide-react-native';
import { FooterBar, SpreeMark, SpreeWordmark } from './SpreeBrand';

const SLIDES = [
  {
    step: '01 / 05',
    badge: 'SPREE ACCOUNT',
    title: 'Create your SPREE account',
    desc: 'Sign in with a 6-digit email code to unlock your permanent Solana deposit address. No passwords or wallet popups.',
  },
  {
    step: '02 / 05',
    badge: 'SOLANA DEPOSIT',
    title: 'Fund SOL, USDC, or USDT',
    desc: 'Send USDC, USDT, or SOL from any wallet or exchange to your SPREE address. Credited automatically in seconds.',
  },
  {
    step: '03 / 05',
    badge: 'SHOP BROWSER',
    title: 'Go to Payment',
    desc: 'Shop Jumia, Jiji, Konga, Chowdeck, Bumpa, Selar, or any Nigerian store right inside the SPREE Shop tab.',
  },
  {
    step: '04 / 05',
    badge: 'BANK TRANSFER',
    title: 'Pick Bank Transfer',
    desc: 'At checkout, choose Pay with Bank Transfer. SPREE reads the merchant checkout screen automatically.',
  },
  {
    step: '05 / 05',
    badge: 'ONE TAP SETTLED',
    title: 'Tap Pay with SPREE',
    desc: 'Confirm in one tap. SPREE settles the exact Naira total to the merchant with a transparent 1% fee on top.',
  },
];

export function OnboardingSlides({ onFinish }: { onFinish: () => void }) {
  const [idx, setIdx] = useState(0);
  const current = SLIDES[idx];
  const isLast = idx === SLIDES.length - 1;

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <View style={styles.brandRow}>
          <SpreeMark size={30} />
          <SpreeWordmark size="md" />
        </View>
        <TouchableOpacity onPress={onFinish} activeOpacity={0.7}>
          <Text style={styles.skip}>Skip</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.card}>
        <View style={styles.cardTop}>
          <Text style={styles.stepLabel}>{current.step}</Text>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{current.badge}</Text>
          </View>
        </View>

        <View style={styles.centerBadge}>
          <SpreeMark size={52} />
        </View>

        <Text style={styles.title}>{current.title}</Text>
        <Text style={styles.desc}>{current.desc}</Text>
      </View>

      <View style={styles.controls}>
        <View style={styles.dots}>
          {SLIDES.map((s, i) => (
            <TouchableOpacity
              key={s.step}
              onPress={() => setIdx(i)}
              style={[styles.dot, i === idx ? styles.dotActive : styles.dotIdle]}
            />
          ))}
        </View>

        <View style={styles.btnRow}>
          {idx > 0 && (
            <TouchableOpacity
              onPress={() => setIdx((v) => Math.max(0, v - 1))}
              style={styles.backBtn}
              activeOpacity={0.75}
            >
              <ChevronLeft size={18} color="#E4E4E7" />
            </TouchableOpacity>
          )}
          <TouchableOpacity
            onPress={() => (isLast ? onFinish() : setIdx((v) => v + 1))}
            style={styles.nextBtn}
            activeOpacity={0.85}
          >
            <Text style={styles.nextBtnText}>{isLast ? "Got it, let's shop" : 'Next'}</Text>
            <ArrowRight size={17} color="#09090B" />
          </TouchableOpacity>
        </View>
      </View>

      <FooterBar />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'space-between',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  skip: {
    color: '#A1A1AA',
    fontSize: 13,
    fontWeight: '600',
  },
  card: {
    flex: 1,
    borderRadius: 28,
    backgroundColor: '#121216',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.09)',
    padding: 22,
    justifyContent: 'center',
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 28,
  },
  stepLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#71717A',
    letterSpacing: 1,
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(184,255,87,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(184,255,87,0.3)',
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#B8FF57',
    letterSpacing: 0.8,
  },
  centerBadge: {
    width: 88,
    height: 88,
    borderRadius: 28,
    backgroundColor: 'rgba(184,255,87,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(184,255,87,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.5,
    marginBottom: 10,
  },
  desc: {
    fontSize: 14,
    color: '#A1A1AA',
    lineHeight: 21,
  },
  controls: {
    marginTop: 20,
    gap: 14,
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
  },
  dot: {
    height: 6,
    borderRadius: 999,
  },
  dotActive: {
    width: 28,
    backgroundColor: '#B8FF57',
  },
  dotIdle: {
    width: 8,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  btnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  backBtn: {
    width: 50,
    height: 50,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextBtn: {
    flex: 1,
    height: 50,
    borderRadius: 16,
    backgroundColor: '#B8FF57',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  nextBtnText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#09090B',
  },
});
