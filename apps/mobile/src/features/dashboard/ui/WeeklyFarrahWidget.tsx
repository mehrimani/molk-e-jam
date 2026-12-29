import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { WeeklyFarrahAnalyticsDto } from '@molk/contracts';
import { t } from '@molk/i18n';
import { useAppTheme } from '@/shared/theme/ThemeProvider';
import { formatFaNumber } from '@/shared/lib/persianFormat';
import { TazhibCard } from '@/shared/ui';

export interface WeeklyFarrahWidgetProps {
  analytics: WeeklyFarrahAnalyticsDto;
}

export function WeeklyFarrahWidget({ analytics }: WeeklyFarrahWidgetProps) {
  const { palette } = useAppTheme();
  const maxVal = Math.max(1, ...analytics.days.map((d) => d.farrahXp));

  return (
    <TazhibCard>
      <View style={styles.header}>
        <Text style={[styles.title, { color: palette.goldBright }]}>
          {t('mobile.dashboard.weeklyChartTitle')}
        </Text>
        <Text style={[styles.total, { color: palette.accent }]}>
          {formatFaNumber(analytics.totalFarrahXp)} {t('mobile.common.xpUnit')}
        </Text>
      </View>

      <View style={styles.chart}>
        {analytics.days.map((day) => {
          const heightPct = Math.max(8, Math.round((day.farrahXp / maxVal) * 100));
          return (
            <View key={day.tehranDate} style={styles.col}>
              <View style={[styles.barTrack, { backgroundColor: palette.lapisCard }]}>
                <View
                  style={[
                    styles.barFill,
                    {
                      height: `${heightPct}%`,
                      backgroundColor: day.isPeak ? palette.goldBright : day.isToday ? palette.accent : palette.gold
                    }
                  ]}
                />
              </View>
              <Text style={[styles.dayLabel, { color: day.isToday ? palette.accent : palette.textMuted }]}>
                {day.shortLabel}
              </Text>
            </View>
          );
        })}
      </View>
    </TazhibCard>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 15, fontWeight: '900' },
  total: { fontSize: 12, fontWeight: '800' },
  chart: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', height: 92, gap: 6 },
  col: { flex: 1, alignItems: 'center', gap: 4, height: '100%' },
  barTrack: { flex: 1, width: '75%', borderRadius: 6, justifyContent: 'flex-end', overflow: 'hidden' },
  barFill: { width: '100%', borderRadius: 6 },
  dayLabel: { fontSize: 10.5, fontWeight: '800' }
});
