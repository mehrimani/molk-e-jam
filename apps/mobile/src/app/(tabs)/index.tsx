import React, { useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { t } from '@molk/i18n';
import { mobileApi } from '@/platform/api';
import { haptics } from '@/platform/haptics';
import { useAppTheme } from '@/shared/theme/ThemeProvider';
import { useSecondTicker } from '@/shared/hooks/useSecondTicker';
import { mapErrorToMessage } from '@/shared/lib/errorMapper';
import { GoldButton, ScreenState } from '@/shared/ui';
import { useSessionStore } from '@/store/sessionStore';
import { usePresenceConnection } from '@/features/league/hooks/usePresenceConnection';
import { HeroTelemetryCard } from '@/features/dashboard/ui/HeroTelemetryCard';
import { DailyQuestsWidget } from '@/features/dashboard/ui/DailyQuestsWidget';
import { AchievementsRibbonWidget } from '@/features/dashboard/ui/AchievementsRibbonWidget';
import { RoyalChestsWidget } from '@/features/dashboard/ui/RoyalChestsWidget';
import { LeagueQueueWidget } from '@/features/dashboard/ui/LeagueQueueWidget';
import { WeeklyFarrahWidget } from '@/features/dashboard/ui/WeeklyFarrahWidget';
import { LiveEventWidget } from '@/features/dashboard/ui/LiveEventWidget';

export default function CommandHallScreen() {
  const { palette } = useAppTheme();
  const queryClient = useQueryClient();
  const { toggleRankedQueue, toggleQuickMatchQueue } = usePresenceConnection();

  const rankedQueue = useSessionStore((s) => s.rankedQueue);
  const quickMatchQueue = useSessionStore((s) => s.quickMatchQueue);
  const selectedHeroId = useSessionStore((s) => s.selectedHeroId);
  const setWallet = useSessionStore((s) => s.setWallet);
  const setThemeId = useSessionStore((s) => s.setThemeId);
  const setUnreadNotifications = useSessionStore((s) => s.setUnreadNotifications);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const dashboardQuery = useQuery({
    queryKey: ['dashboard'],
    queryFn: async () => {
      const data = await mobileApi.dashboard.fetchDashboard();
      setWallet(data.wallet);
      setUnreadNotifications(data.unreadNotificationCount);
      if (data.treasurySummary?.equippedThemeVariant) {
        setThemeId(data.treasurySummary.equippedThemeVariant);
      }
      return data;
    }
  });

  const elapsed = useSecondTicker(dashboardQuery.data?.serverNowUtc);

  async function runAction(id: string, fn: () => Promise<unknown>, fallbackKey: string) {
    setBusyId(id);
    setErrorMsg(null);
    try {
      await fn();
      void haptics.light();
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    } catch (err) {
      void haptics.error();
      setErrorMsg(mapErrorToMessage(err, fallbackKey));
    } finally {
      setBusyId(null);
    }
  }

  if (dashboardQuery.isLoading) {
    return (
      <View style={[styles.center, { backgroundColor: palette.obsidian }]}>
        <ScreenState mode="loading" />
      </View>
    );
  }

  if (dashboardQuery.isError || !dashboardQuery.data) {
    return (
      <View style={[styles.center, { backgroundColor: palette.obsidian }]}>
        <ScreenState
          mode="error"
          message={mapErrorToMessage(dashboardQuery.error, 'dashboard.api.loadError')}
          onRetry={() => void dashboardQuery.refetch()}
        />
      </View>
    );
  }

  const data = dashboardQuery.data;
  const activeHero =
    data.heroStats?.heroes.find((h) => h.heroId === selectedHeroId) ??
    data.heroStats?.heroes.find((h) => h.isOwned) ??
    data.heroStats?.heroes[0];

  return (
    <ScrollView
      style={{ backgroundColor: palette.obsidian }}
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={dashboardQuery.isRefetching}
          onRefresh={() => void dashboardQuery.refetch()}
          tintColor={palette.goldBright}
        />
      }
    >
      {errorMsg ? (
        <Text style={[styles.errorBanner, { color: palette.crimsonBright }]}>{errorMsg}</Text>
      ) : null}

      <LeagueQueueWidget
        league={data.league}
        rankedQueue={rankedQueue}
        quickMatchQueue={quickMatchQueue}
        onToggleRanked={() =>
          void runAction('ranked', () => toggleRankedQueue(Boolean(rankedQueue?.inQueue)), 'app.errors.rankedQueue')
        }
        onToggleQuickMatch={() =>
          void runAction(
            'quick',
            () => toggleQuickMatchQueue(Boolean(quickMatchQueue?.inQueue)),
            'app.errors.quickMatchQueue'
          )
        }
        onOpenOffline={() => router.push('/match/offline')}
      />

      <View style={styles.quickLinks}>
        <GoldButton
          label={t('mobile.dashboard.seasonPassTitle')}
          onPress={() => router.push('/modals/season-pass')}
          variant="secondary"
          compact
          style={styles.quickBtn}
        />
        <GoldButton
          label={t('mobile.dashboard.rajazTitle')}
          onPress={() => router.push('/modals/rajaz-browser')}
          variant="secondary"
          compact
          style={styles.quickBtn}
        />
        <GoldButton
          label={t('mobile.dashboard.friendsTitle')}
          onPress={() => router.push('/modals/friends')}
          variant="secondary"
          compact
          style={styles.quickBtn}
        />
      </View>

      <LiveEventWidget
        data={data.activeEvent}
        tickOffsetSeconds={elapsed}
        busy={busyId === 'event'}
        onPlay={(eventId) =>
          void runAction(
            'event',
            async () => {
              const res = await mobileApi.events.playEvent(eventId, selectedHeroId ?? undefined);
              router.push(`/match/${res.roomCode}`);
            },
            'app.errors.liveEventJoin'
          )
        }
        onClaimMilestone={(eventId, idx) =>
          void runAction(
            'event',
            () => mobileApi.events.claimMilestone(eventId, idx),
            'app.errors.liveEventClaim'
          )
        }
      />

      <HeroTelemetryCard hero={activeHero} />

      <DailyQuestsWidget
        data={data.dailyQuests}
        busyId={busyId}
        onClaim={(id) =>
          void runAction(id, () => mobileApi.quests.claimDailyQuest(id), 'quests.errors.claimDailyFailed')
        }
        onReroll={(id) =>
          void runAction(id, () => mobileApi.quests.rerollDailyQuest(id), 'quests.errors.rerollFailed')
        }
      />

      <RoyalChestsWidget
        chests={data.chests}
        tickOffsetSeconds={elapsed}
        busyId={busyId}
        onOpenFree={() =>
          void runAction('free', () => mobileApi.chests.openFreeChest(), 'chests.errors.openFreeChest')
        }
        onStartVictory={(id) =>
          void runAction(id, () => mobileApi.chests.startVictoryChest(id), 'chests.errors.startVictoryChest')
        }
        onOpenVictory={(id) =>
          void runAction(id, () => mobileApi.chests.openVictoryChest(id), 'chests.errors.openVictoryChest')
        }
        onSpeedupVictory={(id) =>
          void runAction(id, () => mobileApi.chests.speedupVictoryChest(id), 'chests.errors.speedupVictoryChest')
        }
      />

      <AchievementsRibbonWidget
        summary={data.achievementsSummary}
        onOpenAll={() => router.push('/modals/achievements')}
      />

      <WeeklyFarrahWidget analytics={data.weeklyFarrah} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  container: { padding: 14, gap: 12, paddingBottom: 28 },
  quickLinks: { flexDirection: 'row', gap: 8 },
  quickBtn: { flex: 1 },
  errorBanner: { fontSize: 12, fontWeight: '800', textAlign: 'center' }
});
