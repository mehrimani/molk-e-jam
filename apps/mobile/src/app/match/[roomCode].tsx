import React, { useEffect, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { t } from '@molk/i18n';
import { useAppTheme } from '@/shared/theme/ThemeProvider';
import { formatFaNumber } from '@/shared/lib/persianFormat';
import { Badge, CountdownRing, GoldButton, ScreenState } from '@/shared/ui';
import { useActiveRoomStore } from '@/store/activeRoomStore';
import { useMatchSession } from '@/features/board/hooks/useMatchSession';
import { computeRemainingSeconds } from '@/features/board/lib/turnTimer';
import { BoardGrid } from '@/features/board/ui/BoardGrid';
import { TurnActionBar } from '@/features/board/ui/TurnActionBar';
import { BoardBottomSheet } from '@/features/board/ui/BoardBottomSheet';
import { LiveMatchModals } from '@/features/board/ui/LiveMatchModals';
import { filterMutedRajazBroadcasts } from '@/features/rajaz/lib/rajazCooldown';
import { TradeAndPactModal } from '@/features/board/ui/TradeAndPactModal';

export default function MatchScreen() {
  const { palette } = useAppTheme();
  const params = useLocalSearchParams<{ roomCode?: string; spectate?: string }>();
  const roomCode = params.roomCode ?? 'offline';
  const isSpectatorRequested = params.spectate === '1';

  const {
    connecting,
    connectionState,
    reconnecting,
    errorMsg,
    isOffline,
    myPlayerId,
    sendIntent,
    reclaimControl,
    sendRajaz
  } = useMatchSession(roomCode, isSpectatorRequested);

  const gameState = useActiveRoomStore((s) => s.gameState);
  const isSpectator = useActiveRoomStore((s) => s.isSpectator);
  const spectatorDelaySeconds = useActiveRoomStore((s) => s.spectatorDelaySeconds);
  const botTakeoverActive = useActiveRoomStore((s) => s.botTakeoverActive);
  const turnTimer = useActiveRoomStore((s) => s.turnTimer);
  const latestRajaz = useActiveRoomStore((s) => s.latestRajaz);
  const mutedPlayerIds = useActiveRoomStore((s) => s.mutedPlayerIds);
  const visibleRajaz = latestRajaz
    ? (filterMutedRajazBroadcasts([latestRajaz], mutedPlayerIds)[0] ?? null)
    : null;

  const [selectedTileId, setSelectedTileId] = useState<number | null>(0);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(() =>
    computeRemainingSeconds(turnTimer?.endsAtUtc)
  );
  const [tradeModalOpen, setTradeModalOpen] = useState(false);

  useEffect(() => {
    if (!turnTimer) {
      setRemainingSeconds(0);
      return;
    }

    const syncRemaining = () => {
      setRemainingSeconds(computeRemainingSeconds(turnTimer.endsAtUtc, Date.now()));
    };

    syncRemaining();
    const interval = setInterval(syncRemaining, 1000);
    const appSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') syncRemaining();
    });

    return () => {
      clearInterval(interval);
      appSub.remove();
    };
  }, [turnTimer]);

  const showReconnectBanner =
    !isOffline && !connecting && (reconnecting || connectionState === 'disconnected');

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.obsidian }]}>
      <View style={[styles.topBar, { backgroundColor: palette.lapisDeep, borderBottomColor: palette.cardBorder }]}>
        <GoldButton label={t('mobile.common.back')} onPress={() => router.back()} compact variant="ghost" />
        <View style={styles.titleBlock}>
          <Text style={[styles.roomTitle, { color: palette.goldBright }]}>
            {isOffline
              ? t('mobile.board.offlineTitle')
              : t('mobile.board.roomLabel', { code: roomCode })}
          </Text>
          {isOffline ? (
            <Badge label={t('mobile.common.offlineNotice')} tone="warning" />
          ) : null}
        </View>
        {turnTimer ? (
          <CountdownRing
            remainingSeconds={remainingSeconds}
            totalSeconds={Math.max(1, turnTimer.durationSeconds)}
            size={40}
          />
        ) : (
          <View style={styles.timerSpacer} />
        )}
      </View>

      {showReconnectBanner ? (
        <View style={[styles.banner, { backgroundColor: palette.warning }]}>
          <Text style={[styles.bannerText, { color: palette.ink }]}>
            {reconnecting
              ? t('mobile.board.reconnectingBanner')
              : t('mobile.board.disconnectedBanner')}
          </Text>
        </View>
      ) : null}

      {isSpectator ? (
        <View style={[styles.banner, { backgroundColor: palette.accentFaint }]}>
          <Text style={[styles.bannerText, { color: palette.accent }]}>
            {t('mobile.board.spectatorBanner', { seconds: formatFaNumber(spectatorDelaySeconds) })}
          </Text>
        </View>
      ) : null}

      {botTakeoverActive ? (
        <View style={[styles.banner, styles.bannerRow, { backgroundColor: palette.goldDim }]}>
          <Text style={[styles.bannerText, { color: palette.goldBright }]}>
            {t('mobile.board.botTakeoverBanner')}
          </Text>
          <GoldButton
            label={t('mobile.board.reclaimControl')}
            onPress={() => void reclaimControl()}
            compact
            variant="primary"
          />
        </View>
      ) : null}

      {visibleRajaz ? (
        <View style={[styles.banner, { backgroundColor: palette.lapisCard }]}>
          <Text style={[styles.bannerText, { color: palette.goldBright }]} numberOfLines={1}>
            {visibleRajaz.senderName}: {visibleRajaz.displayText}
          </Text>
        </View>
      ) : null}

      {connecting ? (
        <View style={styles.center}>
          <ScreenState mode="loading" />
        </View>
      ) : errorMsg || !gameState ? (
        <View style={styles.center}>
          <ScreenState mode="error" message={errorMsg ?? undefined} onRetry={() => router.back()} />
        </View>
      ) : (
        <View style={styles.body}>
          <View style={styles.boardWrap}>
            <BoardGrid
              state={gameState}
              selectedTileId={selectedTileId}
              onSelectTile={setSelectedTileId}
            />
          </View>
          <TurnActionBar
            state={gameState}
            myPlayerId={myPlayerId ?? ''}
            isSpectator={isSpectator}
            onIntent={(intent) => void sendIntent(intent)}
          />
          <BoardBottomSheet
            state={gameState}
            myPlayerId={myPlayerId ?? ''}
            selectedTileId={selectedTileId}
            isOffline={isOffline}
            isSpectator={isSpectator}
            onIntent={(intent) => void sendIntent(intent)}
            onSendRajaz={(kind, itemId) => void sendRajaz(kind, itemId)}
            onOpenTradePact={() => setTradeModalOpen(true)}
          />
          <TradeAndPactModal
            visible={tradeModalOpen && !isSpectator}
            state={gameState}
            myPlayerId={myPlayerId ?? ''}
            onClose={() => setTradeModalOpen(false)}
            onIntent={(intent) => void sendIntent(intent)}
          />
          <LiveMatchModals
            state={gameState}
            myPlayerId={myPlayerId ?? ''}
            onIntent={(intent) => void sendIntent(intent)}
          />
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1
  },
  titleBlock: { alignItems: 'center', gap: 4 },
  roomTitle: { fontSize: 14, fontWeight: '900' },
  timerSpacer: { width: 40 },
  banner: { paddingHorizontal: 12, paddingVertical: 6, alignItems: 'center' },
  bannerRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  bannerText: { fontSize: 11.5, fontWeight: '800', flexShrink: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  body: { flex: 1 },
  boardWrap: { paddingVertical: 8, alignItems: 'center' }
});
