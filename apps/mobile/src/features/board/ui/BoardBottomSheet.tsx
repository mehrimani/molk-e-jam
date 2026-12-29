import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { TILES } from '@molk/game-data';
import type { GameState, PlayerIntent, RajazKind } from '@molk/contracts';
import { t } from '@molk/i18n';
import { useAppTheme } from '@/shared/theme/ThemeProvider';
import { formatFaNumber } from '@/shared/lib/persianFormat';
import { Badge, GoldButton } from '@/shared/ui';
import { useActiveRoomStore } from '@/store/activeRoomStore';

type SheetTab = 'deed' | 'assets' | 'logs' | 'rajaz';

export interface BoardBottomSheetProps {
  state: GameState;
  myPlayerId: string;
  selectedTileId: number | null;
  onIntent: (intent: PlayerIntent) => void;
  onSendRajaz: (kind: RajazKind, itemId: string) => void;
}

const QUICK_EMOJIS = ['emoji_crown', 'emoji_sword', 'emoji_fire', 'emoji_laugh'];

export function BoardBottomSheet({
  state,
  myPlayerId,
  selectedTileId,
  onIntent,
  onSendRajaz
}: BoardBottomSheetProps) {
  const { palette } = useAppTheme();
  const [tab, setTab] = useState<SheetTab>('deed');
  const mutedIds = useActiveRoomStore((s) => s.mutedPlayerIds);
  const toggleMute = useActiveRoomStore((s) => s.toggleMutePlayer);

  const selectedTile = selectedTileId !== null ? TILES[selectedTileId] : TILES[0];
  const prop = selectedTile ? state.properties[selectedTile.id] : undefined;
  const owner = prop?.ownerId ? state.players.find((p) => p.id === prop.ownerId) : undefined;
  const myTiles = TILES.filter((tile) => state.properties[tile.id]?.ownerId === myPlayerId);

  const tabs: Array<{ key: SheetTab; label: string }> = [
    { key: 'deed', label: t('mobile.board.sheetDeed') },
    { key: 'assets', label: t('mobile.board.sheetAssets') },
    { key: 'logs', label: t('mobile.board.sheetLogs') },
    { key: 'rajaz', label: t('mobile.board.sheetRajaz') }
  ];

  return (
    <View style={[styles.sheet, { backgroundColor: palette.lapisDeep, borderTopColor: palette.cardBorder }]}>
      <View style={[styles.tabRow, { borderBottomColor: palette.cardBorder }]}>
        {tabs.map((item) => (
          <Pressable
            key={item.key}
            onPress={() => setTab(item.key)}
            style={[
              styles.tabBtn,
              tab === item.key && { backgroundColor: palette.lapisCard, borderColor: palette.gold }
            ]}
          >
            <Text style={[styles.tabText, { color: tab === item.key ? palette.goldBright : palette.textMuted }]}>
              {item.label}
            </Text>
          </Pressable>
        ))}
      </View>

      <ScrollView style={styles.content} contentContainerStyle={styles.contentInner}>
        {tab === 'deed' && selectedTile ? (
          <View style={styles.section}>
            <View style={styles.rowBetween}>
              <Text style={[styles.heading, { color: palette.goldBright }]}>{selectedTile.name}</Text>
              {prop?.mortgaged ? <Badge label={t('mobile.board.mortgaged')} tone="warning" /> : null}
            </View>
            <Text style={[styles.line, { color: palette.textLight }]}>
              {t('mobile.board.priceLabel')}: {formatFaNumber(selectedTile.price ?? 0)}
            </Text>
            <Text style={[styles.line, { color: palette.textMuted }]}>
              {t('mobile.board.ownerLabel')}: {owner ? owner.name : t('mobile.board.unowned')}
            </Text>
          </View>
        ) : null}

        {tab === 'assets' ? (
          myTiles.length === 0 ? (
            <Text style={[styles.line, { color: palette.textMuted }]}>{t('mobile.common.empty')}</Text>
          ) : (
            myTiles.map((tile) => {
              const p = state.properties[tile.id];
              return (
                <View
                  key={tile.id}
                  style={[styles.assetRow, { backgroundColor: palette.lapisCard, borderColor: palette.cardBorder }]}
                >
                  <View style={styles.assetMeta}>
                    <Text style={[styles.assetName, { color: palette.textLight }]}>{tile.name}</Text>
                    <Text style={[styles.assetLevel, { color: palette.textMuted }]}>
                      {t('mobile.board.levelLabel', { level: formatFaNumber(p?.level ?? 0) })}
                    </Text>
                  </View>
                  <View style={styles.assetActions}>
                    <GoldButton
                      label={t('mobile.board.build', { cost: formatFaNumber(tile.buildCost ?? 0) })}
                      onPress={() => onIntent({ type: 'BUILD', tileId: tile.id })}
                      compact
                    />
                    <GoldButton
                      label={p?.mortgaged ? t('mobile.board.unmortgage') : t('mobile.board.mortgage')}
                      onPress={() => onIntent({ type: 'TOGGLE_MORTGAGE', tileId: tile.id })}
                      compact
                      variant="secondary"
                    />
                  </View>
                </View>
              );
            })
          )
        ) : null}

        {tab === 'logs'
          ? state.logs.slice(0, 12).map((entry) => (
              <Text key={entry.id} style={[styles.logLine, { color: palette.textLight }]}>
                {entry.text}
              </Text>
            ))
          : null}

        {tab === 'rajaz' ? (
          <View style={styles.section}>
            <View style={styles.emojiRow}>
              {QUICK_EMOJIS.map((emojiId) => (
                <GoldButton
                  key={emojiId}
                  label={emojiId.replace('emoji_', '')}
                  onPress={() => onSendRajaz('emoji', emojiId)}
                  compact
                  variant="secondary"
                />
              ))}
            </View>
            <Text style={[styles.line, { color: palette.textMuted }]}>{t('mobile.board.muteOpponents')}</Text>
            <View style={styles.emojiRow}>
              {state.players
                .filter((p) => p.id !== myPlayerId)
                .map((p) => (
                  <GoldButton
                    key={p.id}
                    label={p.name}
                    onPress={() => toggleMute(p.id)}
                    compact
                    variant={mutedIds.includes(p.id) ? 'danger' : 'ghost'}
                  />
                ))}
            </View>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1, borderTopWidth: 1, minHeight: 165 },
  tabRow: { flexDirection: 'row', gap: 6, padding: 8, borderBottomWidth: 1 },
  tabBtn: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center'
  },
  tabText: { fontSize: 12, fontWeight: '800' },
  content: { flex: 1 },
  contentInner: { padding: 12, gap: 8 },
  section: { gap: 6 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heading: { fontSize: 14.5, fontWeight: '900' },
  line: { fontSize: 12, fontWeight: '700' },
  assetRow: { borderWidth: 1, borderRadius: 10, padding: 8, gap: 6 },
  assetMeta: { flexDirection: 'row', justifyContent: 'space-between' },
  assetName: { fontSize: 12.5, fontWeight: '800' },
  assetLevel: { fontSize: 11 },
  assetActions: { flexDirection: 'row', gap: 6 },
  logLine: { fontSize: 11.5, lineHeight: 17 },
  emojiRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 }
});
