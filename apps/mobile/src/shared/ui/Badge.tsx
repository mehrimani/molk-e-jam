import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../theme/ThemeProvider';

export type BadgeTone = 'gold' | 'accent' | 'success' | 'warning' | 'danger' | 'neutral';

export interface BadgeProps {
  label: string;
  tone?: BadgeTone;
}

export function Badge({ label, tone = 'gold' }: BadgeProps) {
  const { palette, fontFamily } = useAppTheme();

  const colorMap: Record<BadgeTone, { bg: string; border: string; text: string }> = {
    gold: { bg: palette.goldDim, border: palette.gold, text: palette.goldBright },
    accent: { bg: palette.accentFaint, border: palette.accent, text: palette.accent },
    success: { bg: 'rgba(52, 211, 153, 0.16)', border: palette.success, text: palette.success },
    warning: { bg: 'rgba(251, 191, 36, 0.16)', border: palette.warning, text: palette.warning },
    danger: { bg: 'rgba(220, 76, 76, 0.18)', border: palette.crimsonBright, text: palette.crimsonBright },
    neutral: { bg: palette.lapisCard, border: palette.cardBorder, text: palette.textMuted }
  };

  const c = colorMap[tone];

  return (
    <View style={[styles.badge, { backgroundColor: c.bg, borderColor: c.border }]}>
      <Text style={[styles.text, { color: c.text, fontFamily: fontFamily('800') }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
    alignSelf: 'flex-start'
  },
  text: {
    fontSize: 10.5,
    fontWeight: '800'
  }
});
