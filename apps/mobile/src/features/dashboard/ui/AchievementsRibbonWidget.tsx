import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { AchievementsSummaryDto } from '@molk/contracts';
import { t } from '@molk/i18n';
import { useAppTheme } from '@/shared/theme/ThemeProvider';
import { formatFaNumber } from '@/shared/lib/persianFormat';
import { Badge, GoldButton, TazhibCard } from '@/shared/ui';

export interface AchievementsRibbonWidgetProps {
  summary: AchievementsSummaryDto | null;
  onOpenAll: () => void;
}

export function AchievementsRibbonWidget({ summary, onOpenAll }: AchievementsRibbonWidgetProps) {
  const { palette } = useAppTheme();
  if (!summary) return null;

  return (
    <TazhibCard>
      <View style={styles.header}>
        <Text style={[styles.title, { color: palette.goldBright }]}>
          {t('mobile.dashboard.achievementsTitle')} ({formatFaNumber(summary.unlockedCount)}/
          {formatFaNumber(summary.totalCount)})
        </Text>
        <GoldButton label={t('mobile.dashboard.viewAll')} onPress={onOpenAll} compact variant="ghost" />
      </View>
      <View style={styles.badges}>
        {summary.pinnedAchievements.length === 0 ? (
          <Text style={[styles.empty, { color: palette.textMuted }]}>{t('mobile.common.empty')}</Text>
        ) : (
          summary.pinnedAchievements.map((item) => (
            <Badge key={item.id} label={item.titleFa} tone={item.claimed ? 'success' : 'gold'} />
          ))
        )}
      </View>
    </TazhibCard>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 14, fontWeight: '900' },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  empty: { fontSize: 12 }
});
