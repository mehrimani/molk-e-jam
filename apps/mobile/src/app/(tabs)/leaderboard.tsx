import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { t } from '@molk/i18n';
import { mobileApi } from '@/platform/api';
import { useAppTheme } from '@/shared/theme/ThemeProvider';
import { formatFaNumber } from '@/shared/lib/persianFormat';
import { Badge, GoldButton, ScreenState, TazhibCard } from '@/shared/ui';

type BoardTab = 'global' | 'friends';

export default function LeaderboardScreen() {
  const { palette } = useAppTheme();
  const [tab, setTab] = useState<BoardTab>('global');

  const globalQuery = useQuery({
    queryKey: ['leaderboard'],
    queryFn: () => mobileApi.league.fetchLeaderboard(30)
  });

  const friendsQuery = useQuery({
    queryKey: ['friends'],
    queryFn: () => mobileApi.social.fetchFriends(),
    enabled: tab === 'friends'
  });

  return (
    <ScrollView style={{ backgroundColor: palette.obsidian }} contentContainerStyle={styles.container}>
      <Text style={[styles.title, { color: palette.goldBright }]}>{t('mobile.leaderboard.title')}</Text>

      <View style={styles.tabs}>
        <GoldButton
          label={t('mobile.leaderboard.globalTab')}
          onPress={() => setTab('global')}
          variant={tab === 'global' ? 'primary' : 'secondary'}
          compact
          style={styles.flex}
        />
        <GoldButton
          label={t('mobile.leaderboard.friendsTab')}
          onPress={() => setTab('friends')}
          variant={tab === 'friends' ? 'primary' : 'secondary'}
          compact
          style={styles.flex}
        />
      </View>

      {tab === 'global' ? (
        globalQuery.isLoading ? (
          <ScreenState mode="loading" />
        ) : globalQuery.isError ? (
          <ScreenState mode="error" onRetry={() => void globalQuery.refetch()} />
        ) : (
          (globalQuery.data?.entries ?? []).map((entry) => (
            <TazhibCard key={entry.userId} compact>
              <View style={styles.row}>
                <Badge label={`#${formatFaNumber(entry.rank)}`} tone={entry.rank <= 3 ? 'gold' : 'neutral'} />
                <View style={styles.meta}>
                  <Text style={[styles.name, { color: palette.textLight }]}>{entry.displayName}</Text>
                  <Text style={[styles.sub, { color: palette.textMuted }]}>
                    {t('mobile.leaderboard.winsMeta', {
                      wins: formatFaNumber(entry.wins),
                      matches: formatFaNumber(entry.matchesPlayed)
                    })}
                  </Text>
                </View>
                <Text style={[styles.mmr, { color: palette.accent }]}>
                  {t('mobile.leaderboard.mmrLabel', { mmr: formatFaNumber(entry.mmr) })}
                </Text>
              </View>
            </TazhibCard>
          ))
        )
      ) : friendsQuery.isLoading ? (
        <ScreenState mode="loading" />
      ) : friendsQuery.isError ? (
        <ScreenState mode="error" onRetry={() => void friendsQuery.refetch()} />
      ) : (friendsQuery.data?.friends ?? []).length === 0 ? (
        <ScreenState mode="empty" />
      ) : (
        (friendsQuery.data?.friends ?? [])
          .slice()
          .sort((a, b) => b.mmr - a.mmr)
          .map((friend, idx) => (
            <TazhibCard key={friend.userId} compact>
              <View style={styles.row}>
                <Badge label={`#${formatFaNumber(idx + 1)}`} tone="accent" />
                <View style={styles.meta}>
                  <Text style={[styles.name, { color: palette.textLight }]}>{friend.displayName}</Text>
                  <Text style={[styles.sub, { color: palette.textMuted }]}>{friend.playerTag}</Text>
                </View>
                <Text style={[styles.mmr, { color: palette.goldBright }]}>
                  {t('mobile.leaderboard.mmrLabel', { mmr: formatFaNumber(friend.mmr) })}
                </Text>
              </View>
            </TazhibCard>
          ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 14, gap: 10, paddingBottom: 28 },
  title: { fontSize: 18, fontWeight: '900' },
  tabs: { flexDirection: 'row', gap: 8 },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  meta: { flex: 1, gap: 2 },
  name: { fontSize: 13, fontWeight: '800' },
  sub: { fontSize: 11 },
  mmr: { fontSize: 12, fontWeight: '900' }
});
