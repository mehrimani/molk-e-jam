import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { DailyQuestsResponse } from '@molk/contracts';
import { t } from '@molk/i18n';
import { useAppTheme } from '@/shared/theme/ThemeProvider';
import { formatFaNumber } from '@/shared/lib/persianFormat';
import { Badge, GoldButton, ProgressBar, TazhibCard } from '@/shared/ui';

export interface DailyQuestsWidgetProps {
  data: DailyQuestsResponse | null;
  busyId: string | null;
  onClaim: (questId: string) => void;
  onReroll: (questId: string) => void;
}

export function DailyQuestsWidget({ data, busyId, onClaim, onReroll }: DailyQuestsWidgetProps) {
  const { palette } = useAppTheme();
  if (!data) return null;

  return (
    <TazhibCard>
      <View style={styles.header}>
        <Text style={[styles.title, { color: palette.goldBright }]}>
          {t('mobile.dashboard.dailyQuestsTitle')}
        </Text>
        <Badge
          label={t('mobile.dashboard.reroll', { count: formatFaNumber(data.rerollsRemaining) })}
          tone="accent"
        />
      </View>

      <View style={styles.list}>
        {data.quests.map((q) => {
          const percent = q.target > 0 ? Math.min(100, (q.progress / q.target) * 100) : 0;
          return (
            <View
              key={q.id}
              style={[styles.item, { backgroundColor: palette.lapisCard, borderColor: palette.cardBorder }]}
            >
              <View style={styles.itemTop}>
                <Text style={[styles.questTitle, { color: palette.textLight }]} numberOfLines={1}>
                  {q.titleFa}
                </Text>
                <Text style={[styles.progressText, { color: palette.textMuted }]}>
                  {formatFaNumber(q.progress)}/{formatFaNumber(q.target)}
                </Text>
              </View>
              <ProgressBar percent={percent} tone={q.completed ? 'success' : 'gold'} height={6} />
              <View style={styles.itemActions}>
                {q.claimed ? (
                  <Badge label={t('mobile.common.claimed')} tone="success" />
                ) : q.completed ? (
                  <GoldButton
                    label={t('mobile.common.claim')}
                    onPress={() => onClaim(q.id)}
                    compact
                    loading={busyId === q.id}
                  />
                ) : (
                  <GoldButton
                    label={t('mobile.dashboard.reroll', { count: formatFaNumber(data.rerollsRemaining) })}
                    onPress={() => onReroll(q.id)}
                    compact
                    variant="ghost"
                    disabled={data.rerollsRemaining <= 0}
                    loading={busyId === q.id}
                  />
                )}
              </View>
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
  list: { gap: 8 },
  item: { borderWidth: 1, borderRadius: 12, padding: 10, gap: 6 },
  itemTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  questTitle: { flex: 1, fontSize: 12.5, fontWeight: '800' },
  progressText: { fontSize: 11, fontWeight: '700' },
  itemActions: { flexDirection: 'row', justifyContent: 'flex-end' }
});
