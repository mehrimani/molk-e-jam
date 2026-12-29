import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useAppTheme } from '../theme/ThemeProvider';

export interface ProgressBarProps {
  percent: number;
  tone?: 'gold' | 'accent' | 'success';
  height?: number;
}

export function ProgressBar({ percent, tone = 'gold', height = 8 }: ProgressBarProps) {
  const { palette } = useAppTheme();
  const clamped = Math.max(0, Math.min(100, percent));

  const fillColor =
    tone === 'accent' ? palette.accent : tone === 'success' ? palette.success : palette.goldBright;

  return (
    <View style={[styles.track, { height, backgroundColor: palette.lapisCard, borderColor: palette.cardBorder }]}>
      <View style={[styles.fill, { width: `${clamped}%`, backgroundColor: fillColor }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    width: '100%',
    borderRadius: 999,
    borderWidth: 1,
    overflow: 'hidden'
  },
  fill: {
    height: '100%',
    borderRadius: 999
  }
});
