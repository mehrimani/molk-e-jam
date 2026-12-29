import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { t } from '@molk/i18n';
import { mobileApi } from '@/platform/api';
import { haptics } from '@/platform/haptics';
import { useAppTheme } from '@/shared/theme/ThemeProvider';
import { formatFaNumber } from '@/shared/lib/persianFormat';
import { mapErrorToMessage } from '@/shared/lib/errorMapper';
import { Badge, GoldButton, ProgressBar, ScreenState, TazhibCard } from '@/shared/ui';

export default function SeasonPassModal() {
  const { palette } = useAppTheme();
  const queryClient = useQueryClient();
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['season'],
    queryFn: () => mobileApi.season.fetchCurrentSeason()
  });

  async function runAction(key: string, fn: () => Promise<unknown>, fallbackKey: string) {
    setBusyKey(key);
    setErrorMsg(null);
    try {
      await fn();
      void haptics.victory();
      await queryClient.invalidateQueries({ queryKey: ['season'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    } catch (err) {
      setErrorMsg(mapErrorToMessage(err, fallbackKey));
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.obsidian }]}>
      <View style={[styles.header, { borderBottomColor: palette.cardBorder }]}>
        <Text style={[styles.title, { color: palette.goldBright }]}>{t('mobile.season.title')}</Text>
        <GoldButton label={t('mobile.common.close')} onPress={() => router.back()} compact variant="ghost" />
      </View>

      {query.isLoading ? (
        <ScreenState mode="loading" />
      ) : query.isError || !query.data ? (
        <ScreenState mode="error" onRetry={() => void query.refetch()} />
      ) : (
        <ScrollView contentContainerStyle={styles.container}>
          <TazhibCard accentBorder>
            <Text style={[styles.seasonTitle, { color: palette.goldBright }]}>{query.data.fullNameFa}</Text>
            <ProgressBar percent={query.data.progressPercent} tone="accent" />
            {query.data.royalPassUnlocked ? (
              <Badge label={t('mobile.season.royalActive')} tone="success" />
            ) : (
              <GoldButton
                label={t('mobile.season.unlockRoyal', { cost: formatFaNumber(query.data.royalPassGemCost) })}
                onPress={() =>
                  void runAction('unlock', () => mobileApi.season.unlockRoyalPass(), 'season.errors.unlockUnavailable')
                }
                loading={busyKey === 'unlock'}
              />
            )}
          </TazhibCard>

          {errorMsg ? <Text style={[styles.errorText, { color: palette.crimsonBright }]}>{errorMsg}</Text> : null}

          {query.data.tiers.map((tier) => (
            <TazhibCard key={tier.tier} compact>
              <View style={styles.row}>
                <Badge
                  label={t('mobile.season.tierLabel', { tier: formatFaNumber(tier.tier) })}
                  tone={tier.unlocked ? 'gold' : 'neutral'}
                />
                <View style={styles.track}>
                  <Text style={[styles.trackLabel, { color: palette.textMuted }]}>{t('mobile.season.freeTrack')}</Text>
                  <Text style={[styles.reward, { color: palette.textLight }]} numberOfLines={1}>
                    {tier.freeReward.labelFa}
                  </Text>
                  {tier.freeReward.canClaim ? (
                    <GoldButton
                      label={t('mobile.common.claim')}
                      onPress={() =>
                        void runAction(
                          `f-${tier.tier}`,
                          () => mobileApi.season.claimTier(tier.tier, 'free'),
                          'season.errors.claimUnavailable'
                        )
                      }
                      compact
                      loading={busyKey === `f-${tier.tier}`}
                    />
                  ) : null}
                </View>
                <View style={styles.track}>
                  <Text style={[styles.trackLabel, { color: palette.goldBright }]}>{t('mobile.season.royalTrack')}</Text>
                  <Text style={[styles.reward, { color: palette.textLight }]} numberOfLines={1}>
                    {tier.royalReward.labelFa}
                  </Text>
                  {tier.royalReward.canClaim ? (
                    <GoldButton
                      label={t('mobile.common.claim')}
                      onPress={() =>
                        void runAction(
                          `r-${tier.tier}`,
                          () => mobileApi.season.claimTier(tier.tier, 'royal'),
                          'season.errors.claimUnavailable'
                        )
                      }
                      compact
                      variant="accent"
                      loading={busyKey === `r-${tier.tier}`}
                    />
                  ) : null}
                </View>
              </View>
            </TazhibCard>
          ))}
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
  seasonTitle: { fontSize: 15, fontWeight: '900' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  track: { flex: 1, gap: 4 },
  trackLabel: { fontSize: 10, fontWeight: '800' },
  reward: { fontSize: 11.5, fontWeight: '700' },
  errorText: { fontSize: 12, fontWeight: '700', textAlign: 'center' }
});
