import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { MaxPinnedAchievements } from '@molk/contracts';
import { t } from '@molk/i18n';
import { mobileApi } from '@/platform/api';
import { haptics } from '@/platform/haptics';
import { useAppTheme } from '@/shared/theme/ThemeProvider';
import { formatFaNumber } from '@/shared/lib/persianFormat';
import { mapErrorToMessage } from '@/shared/lib/errorMapper';
import { Badge, GoldButton, ProgressBar, ScreenState, TazhibCard } from '@/shared/ui';

export default function AchievementsModal() {
  const { palette } = useAppTheme();
  const queryClient = useQueryClient();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['achievements'],
    queryFn: () => mobileApi.quests.fetchAchievements()
  });

  async function togglePin(id: string) {
    const current = query.data?.pinnedAchievementIds ?? [];
    const next = current.includes(id)
      ? current.filter((item) => item !== id)
      : current.length < MaxPinnedAchievements
        ? [...current, id]
        : current;

    setBusyId(id);
    setErrorMsg(null);
    try {
      await mobileApi.quests.pinAchievements(next);
      void haptics.light();
      await queryClient.invalidateQueries({ queryKey: ['achievements'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    } catch (err) {
      setErrorMsg(mapErrorToMessage(err, 'quests.errors.pinFailed'));
    } finally {
      setBusyId(null);
    }
  }

  async function claim(id: string) {
    setBusyId(id);
    setErrorMsg(null);
    try {
      await mobileApi.quests.claimAchievement(id);
      void haptics.victory();
      await queryClient.invalidateQueries({ queryKey: ['achievements'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    } catch (err) {
      setErrorMsg(mapErrorToMessage(err, 'quests.errors.claimAchievementFailed'));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.obsidian }]}>
      <View style={[styles.header, { borderBottomColor: palette.cardBorder }]}>
        <Text style={[styles.title, { color: palette.goldBright }]}>{t('mobile.achievements.title')}</Text>
        <GoldButton label={t('mobile.common.close')} onPress={() => router.back()} compact variant="ghost" />
      </View>

      {query.isLoading ? (
        <ScreenState mode="loading" />
      ) : query.isError || !query.data ? (
        <ScreenState mode="error" onRetry={() => void query.refetch()} />
      ) : (
        <ScrollView contentContainerStyle={styles.container}>
          <Badge
            label={t('mobile.achievements.pinnedCount', {
              count: formatFaNumber(query.data.pinnedAchievementIds.length),
              max: formatFaNumber(MaxPinnedAchievements)
            })}
            tone="accent"
          />
          {errorMsg ? <Text style={[styles.errorText, { color: palette.crimsonBright }]}>{errorMsg}</Text> : null}

          {query.data.achievements.map((item) => {
            const pct = item.target > 0 ? Math.min(100, (item.progress / item.target) * 100) : 0;
            return (
              <TazhibCard key={item.id} compact>
                <View style={styles.row}>
                  <Text style={[styles.name, { color: palette.goldBright }]}>{item.titleFa}</Text>
                  <Badge label={item.categoryFa} tone="neutral" />
                </View>
                <Text style={[styles.desc, { color: palette.textMuted }]}>{item.descriptionFa}</Text>
                <ProgressBar percent={pct} tone={item.unlocked ? 'success' : 'gold'} height={6} />
                <View style={styles.row}>
                  {item.unlocked && !item.claimed ? (
                    <GoldButton
                      label={t('mobile.common.claim')}
                      onPress={() => void claim(item.id)}
                      compact
                      loading={busyId === item.id}
                    />
                  ) : null}
                  {item.unlocked ? (
                    <GoldButton
                      label={item.isPinned ? t('mobile.common.unpin') : t('mobile.common.pin')}
                      onPress={() => void togglePin(item.id)}
                      compact
                      variant={item.isPinned ? 'accent' : 'secondary'}
                      loading={busyId === item.id}
                    />
                  ) : null}
                </View>
              </TazhibCard>
            );
          })}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 14,
    borderBottomWidth: 1
  },
  title: { fontSize: 17, fontWeight: '900' },
  container: { padding: 14, gap: 10, paddingBottom: 28 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  name: { flex: 1, fontSize: 13.5, fontWeight: '900' },
  desc: { fontSize: 11.5, lineHeight: 17 },
  errorText: { fontSize: 12, fontWeight: '700', textAlign: 'center' }
});
