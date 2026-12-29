import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { HeroTelemetryStatsDto } from '@molk/contracts';
import { t } from '@molk/i18n';
import { useAppTheme } from '@/shared/theme/ThemeProvider';
import { formatFaNumber } from '@/shared/lib/persianFormat';
import { CachedAssetImage, ProgressBar, TazhibCard } from '@/shared/ui';
import { resolveHeroAssetKey } from '@/platform/assetCacheCore';

export interface HeroTelemetryCardProps {
  hero?: HeroTelemetryStatsDto | null;
}

const ATTR_KEYS = ['zoorBazoo', 'takht', 'kherad', 'paydari', 'farrah'] as const;

export function HeroTelemetryCard({ hero }: HeroTelemetryCardProps) {
  const { palette } = useAppTheme();

  if (!hero) return null;
  const heroAssetKey = resolveHeroAssetKey({ id: hero.heroId, heroAssetKey: hero.heroAssetKey });

  return (
    <TazhibCard accentBorder>
      <View style={styles.header}>
        <View style={styles.heroRow}>
          <CachedAssetImage
            assetKey={heroAssetKey}
            accessibilityLabel={hero.heroName}
            style={[styles.portrait, { borderColor: palette.gold }]}
          />
          <View style={styles.titleWrap}>
            <Text style={[styles.name, { color: palette.goldBright }]}>{hero.heroName}</Text>
            <Text style={[styles.subtitle, { color: palette.textMuted }]}>{hero.heroTitle}</Text>
          </View>
        </View>
        <Text style={[styles.sectionTag, { color: palette.accent }]}>
          {t('mobile.dashboard.heroStatsTitle')}
        </Text>
      </View>

      {hero.statsHiddenUntilPurchased ? (
        <Text style={[styles.lockedNote, { color: palette.textMuted }]}>
          {t('mobile.dashboard.statsLocked')}
        </Text>
      ) : (
        <View style={styles.statsList}>
          {ATTR_KEYS.map((key) => {
            const total = hero.totalStats[key];
            const bonus = hero.telemetryBonus[key];
            return (
              <View key={key} style={styles.statRow}>
                <Text style={[styles.statLabel, { color: palette.textLight }]}>
                  {t(`mobile.dashboard.heroAttr.${key}`)}
                </Text>
                <View style={styles.barWrap}>
                  <ProgressBar percent={Math.min(100, total)} tone={bonus > 0 ? 'accent' : 'gold'} />
                </View>
                <Text style={[styles.statValue, { color: palette.goldBright }]}>
                  {formatFaNumber(total)}
                </Text>
              </View>
            );
          })}
        </View>
      )}
    </TazhibCard>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  portrait: { width: 52, height: 52, borderRadius: 12, borderWidth: 1.5 },
  titleWrap: { gap: 2, flex: 1 },
  name: { fontSize: 16, fontWeight: '900' },
  subtitle: { fontSize: 11.5, fontWeight: '600' },
  sectionTag: { fontSize: 10.5, fontWeight: '800' },
  lockedNote: { fontSize: 12, lineHeight: 18 },
  statsList: { gap: 7 },
  statRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  statLabel: { width: 66, fontSize: 11.5, fontWeight: '700' },
  barWrap: { flex: 1 },
  statValue: { width: 28, fontSize: 11.5, fontWeight: '900', textAlign: 'left' }
});
