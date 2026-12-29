import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { MaxPinnedRajazVerses, type GameState, type RajazKind } from '@molk/contracts';
import { RAJAZ_EMOJIS, RAJAZ_VERSES } from '@molk/game-data';
import { t } from '@molk/i18n';
import { mobileApi } from '@/platform/api';
import { useAppTheme } from '@/shared/theme/ThemeProvider';
import { formatFaNumber } from '@/shared/lib/persianFormat';
import { Badge, GoldButton } from '@/shared/ui';
import { useActiveRoomStore } from '@/store/activeRoomStore';
import {
  isRajazSenderMuted,
  resolvePinnedRajazVerses
} from '@/features/rajaz/lib/rajazCooldown';

export interface RajazMatchTabProps {
  state: GameState;
  myPlayerId: string;
  isOffline: boolean;
  cooldownRemainingSeconds: number;
  onSend: (kind: RajazKind, itemId: string) => void;
}

export function RajazMatchTab({
  state,
  myPlayerId,
  isOffline,
  cooldownRemainingSeconds,
  onSend
}: RajazMatchTabProps) {
  const { palette } = useAppTheme();
  const mutedIds = useActiveRoomStore((s) => s.mutedPlayerIds);
  const toggleMute = useActiveRoomStore((s) => s.toggleMutePlayer);

  const catalogQuery = useQuery({
    queryKey: ['rajaz-catalog'],
    queryFn: () => mobileApi.rajaz.fetchCatalog(),
    staleTime: 5 * 60_000,
    enabled: !isOffline
  });

  const emojis = catalogQuery.data?.emojis?.length ? catalogQuery.data.emojis : RAJAZ_EMOJIS;
  const verses = catalogQuery.data?.verses?.length ? catalogQuery.data.verses : RAJAZ_VERSES;
  const maxPins = catalogQuery.data?.maxPins ?? MaxPinnedRajazVerses;

  const pinnedVerses = useMemo(
    () => resolvePinnedRajazVerses(verses, catalogQuery.data?.pinnedVerseIds ?? [], maxPins),
    [verses, catalogQuery.data?.pinnedVerseIds, maxPins]
  );

  const opponents = useMemo(
    () => state.players.filter((p) => p.id !== myPlayerId),
    [state.players, myPlayerId]
  );

  const isCoolingDown = cooldownRemainingSeconds > 0;
  const sendDisabled = isCoolingDown || isOffline;

  return (
    <View style={styles.section}>
      {isCoolingDown ? (
        <View style={[styles.cooldownBox, { backgroundColor: palette.goldDim, borderColor: palette.gold }]}>
          <Text style={[styles.cooldownText, { color: palette.goldBright }]}>
            {t('rajaz.match.cooldown', { seconds: formatFaNumber(cooldownRemainingSeconds) })}
          </Text>
        </View>
      ) : null}

      {isOffline ? (
        <Text style={[styles.hintText, { color: palette.textMuted }]}>
          {t('mobile.rajaz.offlineHint')}
        </Text>
      ) : null}

      <View style={styles.headerRow}>
        <Text style={[styles.sectionTitle, { color: palette.goldBright }]}>
          {t('mobile.rajaz.pinnedVersesTitle', {
            count: formatFaNumber(pinnedVerses.length),
            max: formatFaNumber(maxPins)
          })}
        </Text>
        {!isOffline ? (
          <GoldButton
            label={t('rajaz.match.editPins')}
            onPress={() => router.push('/modals/rajaz-browser')}
            compact
            variant="ghost"
          />
        ) : null}
      </View>

      {pinnedVerses.length === 0 ? (
        <Text style={[styles.hintText, { color: palette.textMuted }]}>
          {t('mobile.rajaz.noPinnedVerses')}
        </Text>
      ) : (
        <View style={styles.verseList}>
          {pinnedVerses.map((verse) => (
            <Pressable
              key={verse.id}
              disabled={sendDisabled}
              onPress={() => onSend('verse', verse.id)}
              style={({ pressed }) => [
                styles.verseCard,
                { backgroundColor: palette.lapisCard, borderColor: palette.cardBorder },
                sendDisabled && styles.disabled,
                pressed && !sendDisabled && styles.pressed
              ]}
            >
              <Text style={[styles.verseText, { color: palette.textLight }]} numberOfLines={2}>
                {verse.fullText}
              </Text>
              <View style={styles.verseMetaRow}>
                <Text style={[styles.verseMeta, { color: palette.goldBright }]}>{verse.heroFa}</Text>
                <Badge label={verse.situationFa} tone="accent" />
              </View>
            </Pressable>
          ))}
        </View>
      )}

      <Text style={[styles.sectionTitle, { color: palette.goldBright }]}>
        {t('mobile.rajaz.emojisTitle')}
      </Text>
      <View style={styles.emojiGrid}>
        {emojis.map((emoji) => (
          <Pressable
            key={emoji.id}
            disabled={sendDisabled}
            onPress={() => onSend('emoji', emoji.id)}
            style={({ pressed }) => [
              styles.emojiChip,
              { backgroundColor: palette.lapisCard, borderColor: palette.cardBorder },
              sendDisabled && styles.disabled,
              pressed && !sendDisabled && styles.pressed
            ]}
          >
            <Text style={styles.emojiSymbol}>{emoji.symbol}</Text>
            <Text style={[styles.emojiLabel, { color: palette.textLight }]} numberOfLines={1}>
              {emoji.nameFa}
            </Text>
          </Pressable>
        ))}
      </View>

      {opponents.length > 0 ? (
        <View style={[styles.muteSection, { borderTopColor: palette.cardBorder }]}>
          <Text style={[styles.hintText, { color: palette.textMuted }]}>
            {t('mobile.board.muteOpponents')}
          </Text>
          <View style={styles.muteRow}>
            {opponents.map((opponent) => {
              const muted = isRajazSenderMuted(opponent.id, mutedIds);
              const statusLabel = muted
                ? t('mobile.rajaz.mutedStatus')
                : t('mobile.rajaz.unmutedStatus');
              return (
                <GoldButton
                  key={opponent.id}
                  label={`${opponent.name} (${statusLabel})`}
                  onPress={() => toggleMute(opponent.id)}
                  compact
                  variant={muted ? 'danger' : 'ghost'}
                />
              );
            })}
          </View>
        </View>
      ) : null}

      <Text style={[styles.footerNote, { color: palette.textMuted }]}>
        {t('mobile.rajaz.noFreeChatHint')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 8 },
  cooldownBox: { borderWidth: 1, borderRadius: 10, paddingVertical: 6, paddingHorizontal: 10 },
  cooldownText: { fontSize: 11.5, fontWeight: '800', textAlign: 'center' },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  sectionTitle: { fontSize: 12.5, fontWeight: '900' },
  hintText: { fontSize: 11.5, fontWeight: '700' },
  verseList: { gap: 6 },
  verseCard: { borderWidth: 1, borderRadius: 10, padding: 9, gap: 6 },
  verseText: { fontSize: 12, lineHeight: 18, fontWeight: '700' },
  verseMetaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 },
  verseMeta: { fontSize: 11, fontWeight: '800' },
  emojiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  emojiChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 5
  },
  emojiSymbol: { fontSize: 15 },
  emojiLabel: { fontSize: 11, fontWeight: '700', maxWidth: 92 },
  muteSection: { borderTopWidth: 1, paddingTop: 8, gap: 6 },
  muteRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  footerNote: { fontSize: 10.5, fontWeight: '600', textAlign: 'center', paddingTop: 2 },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.8 }
});
