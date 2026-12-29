import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { HeroCatalogEntry } from '@molk/contracts';
import { useAppTheme } from '@/shared/theme/ThemeProvider';
import { Badge } from '@/shared/ui';

export interface HeroPickerCardProps {
  hero: HeroCatalogEntry;
  selected: boolean;
  onToggle: () => void;
}

export function HeroPickerCard({ hero, selected, onToggle }: HeroPickerCardProps) {
  const { palette } = useAppTheme();

  return (
    <Pressable
      onPress={onToggle}
      style={[
        styles.card,
        {
          backgroundColor: selected ? palette.lapisCard : palette.lapisPanel,
          borderColor: selected ? palette.accent : palette.cardBorder
        }
      ]}
    >
      <View style={styles.header}>
        <View style={[styles.avatar, { borderColor: hero.color, backgroundColor: palette.obsidian }]}>
          <Text style={styles.symbol}>{hero.symbol}</Text>
        </View>
        <View style={styles.meta}>
          <Text style={[styles.name, { color: palette.textLight }]} numberOfLines={1}>
            {hero.heroName ?? hero.name}
          </Text>
          <Text style={[styles.subtitle, { color: palette.textMuted }]} numberOfLines={1}>
            {hero.heroTitle ?? hero.name}
          </Text>
        </View>
        {selected ? <Badge label="✓" tone="accent" /> : null}
      </View>
      <Text style={[styles.power, { color: palette.goldBright }]} numberOfLines={1}>
        {hero.powerName}
      </Text>
      <Text style={[styles.desc, { color: palette.textMuted }]} numberOfLines={2}>
        {hero.powerDesc}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '48%',
    borderRadius: 14,
    borderWidth: 1.5,
    padding: 10,
    gap: 6
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center'
  },
  symbol: {
    fontSize: 16
  },
  meta: {
    flex: 1
  },
  name: {
    fontSize: 12.5,
    fontWeight: '900'
  },
  subtitle: {
    fontSize: 10,
    fontWeight: '600'
  },
  power: {
    fontSize: 11,
    fontWeight: '800'
  },
  desc: {
    fontSize: 10.5,
    lineHeight: 15
  }
});
