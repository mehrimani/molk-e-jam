import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../theme/ThemeProvider';

export interface StatTileProps {
  label: string;
  value: string;
  tone?: 'gold' | 'accent' | 'light';
}

export function StatTile({ label, value, tone = 'light' }: StatTileProps) {
  const { palette, fontFamily } = useAppTheme();

  const valueColor =
    tone === 'gold' ? palette.goldBright : tone === 'accent' ? palette.accent : palette.textLight;

  return (
    <View style={[styles.tile, { backgroundColor: palette.lapisCard, borderColor: palette.cardBorder }]}>
      <Text style={[styles.value, { color: valueColor, fontFamily: fontFamily('900') }]}>{value}</Text>
      <Text style={[styles.label, { color: palette.textMuted, fontFamily: fontFamily('700') }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    flex: 1,
    minWidth: 72,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 9,
    paddingHorizontal: 8,
    alignItems: 'center',
    gap: 2
  },
  value: {
    fontSize: 15,
    fontWeight: '900'
  },
  label: {
    fontSize: 10.5,
    fontWeight: '700'
  }
});
