import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { LeagueStatusDto, RankedQueueStatusDto } from '@molk/contracts';
import { t } from '@molk/i18n';
import { useAppTheme } from '@/shared/theme/ThemeProvider';
import { formatCountdownFa, formatFaNumber } from '@/shared/lib/persianFormat';
import { Badge, GoldButton, ProgressBar, TazhibCard } from '@/shared/ui';

export interface LeagueQueueWidgetProps {
  league: LeagueStatusDto | null;
  rankedQueue: RankedQueueStatusDto | null;
  quickMatchQueue: RankedQueueStatusDto | null;
  onToggleRanked: () => void;
  onToggleQuickMatch: () => void;
  onOpenOffline: () => void;
}

export function LeagueQueueWidget({
  league,
  rankedQueue,
  quickMatchQueue,
  onToggleRanked,
  onToggleQuickMatch,
  onOpenOffline
}: LeagueQueueWidgetProps) {
  const { palette } = useAppTheme();
  const isBanned = (league?.queueBanRemainingSeconds ?? 0) > 0;

  return (
    <TazhibCard accentBorder>
      <View style={styles.header}>
        <Text style={[styles.title, { color: palette.goldBright }]}>{t('mobile.dashboard.leagueTitle')}</Text>
        {league ? <Badge label={league.tierNameFa} tone="gold" /> : null}
      </View>

      {league ? (
        <View style={styles.leagueInfo}>
          <Text style={[styles.mmr, { color: palette.textLight }]}>
            {t('mobile.leaderboard.mmrLabel', { mmr: formatFaNumber(league.mmr) })}
          </Text>
          <ProgressBar percent={league.progressPercent} tone="accent" />
        </View>
      ) : null}

      {isBanned && league ? (
        <Badge
          label={t('mobile.dashboard.queueBan', {
            time: formatCountdownFa(league.queueBanRemainingSeconds)
          })}
          tone="danger"
        />
      ) : null}

      <View style={styles.actions}>
        <GoldButton
          label={
            rankedQueue?.inQueue
              ? t('mobile.dashboard.inQueue', { size: formatFaNumber(rankedQueue.queueSize) })
              : t('mobile.dashboard.rankedQueue')
          }
          onPress={onToggleRanked}
          variant={rankedQueue?.inQueue ? 'danger' : 'primary'}
          disabled={isBanned && !rankedQueue?.inQueue}
          style={styles.flexBtn}
        />
        <GoldButton
          label={
            quickMatchQueue?.inQueue
              ? t('mobile.dashboard.inQueue', { size: formatFaNumber(quickMatchQueue.queueSize) })
              : t('mobile.dashboard.quickMatch')
          }
          onPress={onToggleQuickMatch}
          variant={quickMatchQueue?.inQueue ? 'danger' : 'accent'}
          style={styles.flexBtn}
        />
      </View>

      <GoldButton
        label={t('mobile.dashboard.offlinePracticeBtn')}
        onPress={onOpenOffline}
        variant="ghost"
        compact
      />
    </TazhibCard>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 15, fontWeight: '900' },
  leagueInfo: { gap: 6 },
  mmr: { fontSize: 12.5, fontWeight: '800' },
  actions: { flexDirection: 'row', gap: 8 },
  flexBtn: { flex: 1 }
});
