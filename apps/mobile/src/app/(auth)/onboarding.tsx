import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { StarterHeroCount, type TokenId } from '@molk/contracts';
import { t } from '@molk/i18n';
import { mobileApi } from '@/platform/api';
import { haptics } from '@/platform/haptics';
import { useAppTheme } from '@/shared/theme/ThemeProvider';
import { formatFaNumber } from '@/shared/lib/persianFormat';
import { mapErrorToMessage } from '@/shared/lib/errorMapper';
import { Badge, GoldButton, ScreenState } from '@/shared/ui';
import { useSessionStore } from '@/store/sessionStore';
import { HeroPickerCard } from '@/features/auth/ui/HeroPickerCard';

export default function OnboardingScreen() {
  const { palette } = useAppTheme();
  const setProfile = useSessionStore((s) => s.setProfile);
  const [selectedIds, setSelectedIds] = useState<TokenId[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const heroesQuery = useQuery({
    queryKey: ['heroes'],
    queryFn: () => mobileApi.auth.fetchHeroes()
  });

  function toggleHero(heroId: TokenId) {
    void haptics.light();
    setErrorMsg(null);
    setSelectedIds((prev) => {
      if (prev.includes(heroId)) return prev.filter((id) => id !== heroId);
      if (prev.length >= StarterHeroCount) return prev;
      return [...prev, heroId];
    });
  }

  async function handleConfirm() {
    if (selectedIds.length !== StarterHeroCount) {
      setErrorMsg(t('mobile.onboarding.selectExactError'));
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const updated = await mobileApi.auth.selectStarterHeroes(selectedIds);
      setProfile(updated);
      void haptics.victory();
      router.replace('/(tabs)');
    } catch (err) {
      void haptics.error();
      setErrorMsg(mapErrorToMessage(err, 'auth.errors.selectStartersFallback'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.obsidian }]}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: palette.goldBright }]}>{t('mobile.onboarding.title')}</Text>
        <Text style={[styles.subtitle, { color: palette.textMuted }]}>
          {t('mobile.onboarding.subtitle')}
        </Text>
        <Badge
          tone={selectedIds.length === StarterHeroCount ? 'success' : 'gold'}
          label={t('mobile.onboarding.selectedCounter', {
            count: formatFaNumber(selectedIds.length),
            max: formatFaNumber(StarterHeroCount)
          })}
        />
      </View>

      <ScrollView contentContainerStyle={styles.grid}>
        {heroesQuery.isLoading ? (
          <ScreenState mode="loading" />
        ) : heroesQuery.isError ? (
          <ScreenState mode="error" onRetry={() => void heroesQuery.refetch()} />
        ) : (
          (heroesQuery.data ?? []).map((hero) => (
            <HeroPickerCard
              key={hero.id}
              hero={hero}
              selected={selectedIds.includes(hero.id)}
              onToggle={() => toggleHero(hero.id)}
            />
          ))
        )}
      </ScrollView>

      <View style={[styles.footer, { borderTopColor: palette.cardBorder, backgroundColor: palette.lapisDeep }]}>
        {errorMsg ? (
          <Text style={[styles.errorText, { color: palette.crimsonBright }]}>{errorMsg}</Text>
        ) : null}
        <GoldButton
          label={submitting ? t('mobile.onboarding.saving') : t('mobile.onboarding.confirmButton')}
          onPress={() => void handleConfirm()}
          disabled={selectedIds.length !== StarterHeroCount}
          loading={submitting}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1
  },
  header: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
    gap: 6
  },
  title: {
    fontSize: 20,
    fontWeight: '900'
  },
  subtitle: {
    fontSize: 12.5,
    lineHeight: 19
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    padding: 16,
    gap: 10
  },
  footer: {
    borderTopWidth: 1,
    padding: 16,
    gap: 8
  },
  errorText: {
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center'
  }
});
