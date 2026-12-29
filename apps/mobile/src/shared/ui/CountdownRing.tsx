import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { t } from '@molk/i18n';
import { formatFaNumber } from '../lib/persianFormat';
import { useAppTheme } from '../theme/ThemeProvider';

export interface CountdownRingProps {
  remainingSeconds: number;
  totalSeconds: number;
  size?: number;
}

export function CountdownRing({ remainingSeconds, totalSeconds, size = 46 }: CountdownRingProps) {
  const { palette, fontFamily } = useAppTheme();
  const ratio = totalSeconds > 0 ? Math.max(0, Math.min(1, remainingSeconds / totalSeconds)) : 0;
  const isUrgent = ratio <= 0.3;
  const ringColor = isUrgent ? palette.crimsonBright : ratio <= 0.6 ? palette.warning : palette.accent;

  return (
    <View
      style={[
        styles.ring,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          borderColor: ringColor,
          backgroundColor: palette.lapisCard
        }
      ]}
    >
      <Text style={[styles.value, { color: ringColor, fontFamily: fontFamily('900') }]}>
        {formatFaNumber(Math.max(0, remainingSeconds))}
        {t('mobile.common.secondsShort')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  ring: {
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center'
  },
  value: {
    fontSize: 11.5,
    fontWeight: '900'
  }
});
