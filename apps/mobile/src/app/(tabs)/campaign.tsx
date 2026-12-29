import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { t } from '@molk/i18n';
import { mobileApi } from '@/platform/api';
import { haptics } from '@/platform/haptics';
import { useAppTheme } from '@/shared/theme/ThemeProvider';
import { formatFaNumber } from '@/shared/lib/persianFormat';
import { mapErrorToMessage } from '@/shared/lib/errorMapper';
import { Badge, CachedAssetImage, GoldButton, ProgressBar, ScreenState, TazhibCard } from '@/shared/ui';
import { useSessionStore } from '@/store/sessionStore';

export default function CampaignScreen() {
  const { palette } = useAppTheme();
  const selectedHeroId = useSessionStore((s) => s.selectedHeroId);
  const [startingChapter, setStartingChapter] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['campaign'],
    queryFn: () => mobileApi.campaign.fetchOverview()
  });

  async function handleStart(chapter: number) {
    setStartingChapter(chapter);
    setErrorMsg(null);
    try {
      const res = await mobileApi.campaign.startChapter(chapter, selectedHeroId ?? undefined);
      void haptics.medium();
      router.push(`/match/${res.roomCode}`);
    } catch (err) {
      void haptics.error();
      setErrorMsg(mapErrorToMessage(err, 'app.errors.campaignStart'));
    } finally {
      setStartingChapter(null);
    }
  }

  if (query.isLoading) {
    return (
      <View style={[styles.center, { backgroundColor: palette.obsidian }]}>
        <ScreenState mode="loading" />
      </View>
    );
  }

  if (query.isError || !query.data) {
    return (
      <View style={[styles.center, { backgroundColor: palette.obsidian }]}>
        <ScreenState mode="error" onRetry={() => void query.refetch()} />
      </View>
    );
  }

  const data = query.data;
  const pct = data.totalChapters > 0 ? (data.completedCount / data.totalChapters) * 100 : 0;

  return (
    <ScrollView style={{ backgroundColor: palette.obsidian }} contentContainerStyle={styles.container}>
      <TazhibCard accentBorder>
        <Text style={[styles.title, { color: palette.goldBright }]}>{t('mobile.campaign.title')}</Text>
        <Text style={[styles.subtitle, { color: palette.textMuted }]}>
          {t('mobile.campaign.progress', {
            done: formatFaNumber(data.completedCount),
            total: formatFaNumber(data.totalChapters)
          })}
        </Text>
        <ProgressBar percent={pct} tone="success" />
      </TazhibCard>

      {errorMsg ? <Text style={[styles.errorText, { color: palette.crimsonBright }]}>{errorMsg}</Text> : null}

      {data.chapters.map((ch) => (
        <TazhibCard key={ch.chapter} accentBorder={ch.status === 'unlocked'} style={styles.chapterCard}>
          <CachedAssetImage
            assetKey={ch.tileAssetKey || 'board_center'}
            accessibilityLabel={ch.title}
            style={styles.chapterBanner}
          >
            <View style={styles.bannerScrim} />
            <View style={styles.bannerOverlay}>
              <Text style={[styles.chapterTitle, { color: palette.goldBright }]} numberOfLines={1}>
                {formatFaNumber(ch.chapter)}. {ch.title}
              </Text>
              <Badge
                tone={ch.completed ? 'success' : ch.status === 'unlocked' ? 'accent' : 'neutral'}
                label={
                  ch.completed
                    ? t('mobile.common.claimed')
                    : ch.status === 'locked'
                      ? t('mobile.common.locked')
                      : t('mobile.common.play')
                }
              />
            </View>
          </CachedAssetImage>
          <View style={styles.chapterBody}>
            <Text style={[styles.subtitle, { color: palette.textMuted }]}>{ch.description}</Text>
            <View style={styles.row}>
              <Text style={[styles.reward, { color: palette.accent }]}>
                {t('mobile.campaign.rewardLine', {
                  gold: formatFaNumber(ch.rewardTreasuryGold),
                  xp: formatFaNumber(ch.rewardFarrahXp)
                })}
              </Text>
              <GoldButton
                label={
                  ch.completed ? t('mobile.campaign.replayChapter') : t('mobile.campaign.startChapter')
                }
                onPress={() => void handleStart(ch.chapter)}
                compact
                disabled={ch.status === 'locked'}
                loading={startingChapter === ch.chapter}
                variant={ch.completed ? 'secondary' : 'primary'}
              />
            </View>
          </View>
        </TazhibCard>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  container: { padding: 14, gap: 12, paddingBottom: 28 },
  title: { fontSize: 18, fontWeight: '900' },
  chapterCard: { padding: 0, overflow: 'hidden', gap: 0 },
  chapterBanner: { width: '100%', height: 92, justifyContent: 'flex-end' },
  bannerScrim: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(8, 12, 26, 0.52)' },
  bannerOverlay: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: 12 },
  chapterBody: { padding: 12, gap: 8 },
  chapterTitle: { flex: 1, fontSize: 14.5, fontWeight: '900' },
  subtitle: { fontSize: 12, lineHeight: 18 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  reward: { fontSize: 11.5, fontWeight: '800' },
  errorText: { fontSize: 12, fontWeight: '700', textAlign: 'center' }
});
