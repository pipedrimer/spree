import React from 'react';
import { Linking, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { ArrowUpRight } from 'lucide-react-native';

export function SpreeMark({ size = 30 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="12 10 40 44" fill="none">
      <Path d="M16 26L38 14L48 26L26 38L16 26Z" fill="#B8FF57" />
      <Path d="M16 38L38 26L48 38L26 50L16 38Z" fill="#FFFFFF" />
    </Svg>
  );
}

export function SpreeWordmark({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const fontSize = size === 'sm' ? 14 : size === 'lg' ? 20 : 17;
  return (
    <Text style={[styles.wordmark, { fontSize }]}>
      <Text style={styles.wordmarkLime}>SP</Text>
      <Text style={styles.wordmarkWhite}>REE</Text>
    </Text>
  );
}

export function FooterBar() {
  return (
    <View style={styles.footer}>
      <SpreeWordmark size="sm" />
      <TouchableOpacity
        onPress={() => void Linking.openURL('https://www.coingecko.com/en/api')}
        style={styles.cgPill}
        activeOpacity={0.75}
      >
        <View style={styles.cgDot} />
        <Text style={styles.cgText}>
          Data provided by <Text style={styles.cgBold}>CoinGecko</Text>
        </Text>
        <ArrowUpRight size={12} color="#B8FF57" />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  wordmark: {
    fontWeight: '900',
    letterSpacing: -0.6,
  },
  wordmarkLime: {
    color: '#B8FF57',
  },
  wordmarkWhite: {
    color: '#FFFFFF',
  },
  footer: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.08)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  cgPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(184,255,87,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(184,255,87,0.3)',
  },
  cgDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#B8FF57',
  },
  cgText: {
    fontSize: 10,
    color: '#D4D4D8',
  },
  cgBold: {
    color: '#B8FF57',
    fontWeight: '700',
  },
});
