import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { TILES } from '@molk/game-data';
import type { GameState, PlayerIntent, RajazKind } from '@molk/contracts';
import { t, td } from '@molk/i18n';
import { useAppTheme } from '@/shared/theme/ThemeProvider';
import { formatFaNumber } from '@/shared/lib/persianFormat';
import { Badge, GoldButton } from '@/shared/ui';
import { useActiveRoomStore } from '@/store/activeRoomStore';
import { getAssetControls } from '../lib/assetEligibility';

type SheetTab = 'deed' | 'assets' | 'logs' | 'rajaz';

export interface BoardBottomSheetProps {
  state: GameState;
  myPlayerId: string;
  selectedTileId: number | null;
  isSpectator?: boolean;
  onIntent: (intent: PlayerIntent) => void;
  onSendRajaz: (kind: RajazKind, itemId: string) => void;
  onOpenTradePact: () => void;
}

const QUICK_EMOJIS = ['emoji_crown', 'emoji_sword', 'emoji_fire', 'emoji_laugh'];

export function BoardBottomSheet({
  state,
  myPlayerId,
  selectedTileId,
  isSpectator = false,
  onIntent,
  onSendRajaz,
  onOpenTradePact
}: BoardBottomSheetProps) {
  const { palette } = useAppTheme();
  const [tab, setTab] = useState<SheetTab>('deed');
  const mutedIds = useActiveRoomStore((s) => s.mutedPlayerIds);
  const toggleMute = useActiveRoomStore((s) => s.toggleMutePlayer);

  const selectedTile = selectedTileId !== null ? TILES[selectedTileId] : TILES[0];
  const prop = selectedTile ? state.properties[selectedTile.id] : undefined;
  const owner = prop?.ownerId ? state.players.find((p) => p.id === prop.ownerId) : undefined;
  const myPlayer = state.players.find((p) => p.id === myPlayerId);
  const isMyTurn = state.players[state.currentPlayerIndex]?.id === myPlayerId;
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
          <View style={styles.section}>
            <View style={styles.rowBetween}>
              <Text style={[styles.balanceText, { color: palette.goldBright }]}>
                {t('mobile.board.assetsBalance', { amount: formatFaNumber(myPlayer?.money ?? 0) })}
              </Text>
              {!isSpectator ? (
                <GoldButton
                  label={t('mobile.board.openTradePact')}
                  onPress={onOpenTradePact}
                  compact
                  variant="accent"
                />
              ) : null}
            </View>
            {!isMyTurn && !isSpectator ? (
              <Text style={[styles.hintText, { color: palette.textMuted }]}>
                {t('mobile.board.onlyYourTurnHint')}
              </Text>
            ) : null}
            {myTiles.length === 0 ? (
              <Text style={[styles.line, { color: palette.textMuted }]}>{t('mobile.common.empty')}</Text>
            ) : (
              myTiles.map((tile) => {
                const p = state.properties[tile.id];
                const ctrl = getAssetControls(state, myPlayerId, tile.id);
                const levelText =
                  (p?.level ?? 0) === 5
                    ? t('mobile.board.assetLevelFortress')
                    : (p?.level ?? 0) > 0
                      ? t('mobile.board.assetLevelCaravanserai', { count: formatFaNumber(p?.level ?? 0) })
                      : t('mobile.board.assetLevelBase');
                const reasonKey =
                  (ctrl.build.visible && !ctrl.build.enabled ? ctrl.build.reasonKey : undefined) ??
                  (ctrl.sell.visible && !ctrl.sell.enabled ? ctrl.sell.reasonKey : undefined) ??
                  (!ctrl.mortgage.enabled ? ctrl.mortgage.reasonKey : undefined);
                return (
                  <View
                    key={tile.id}
                    style={[styles.assetRow, { backgroundColor: palette.lapisCard, borderColor: palette.cardBorder }]}
                  >
                    <View style={styles.assetMeta}>
                      <Text style={[styles.assetName, { color: palette.textLight }]}>{tile.name}</Text>
                      <View style={styles.badgeRow}>
                        {p?.mortgaged ? <Badge label={t('mobile.board.mortgaged')} tone="warning" /> : null}
                        <Text style={[styles.assetLevel, { color: palette.textMuted }]}>{levelText}</Text>
                      </View>
                    </View>
                    <Text style={[styles.costLine, { color: palette.textMuted }]}>
                      {ctrl.buildCostBase > 0
                        ? t('mobile.board.assetCostSummary', {
                            build: formatFaNumber(ctrl.build.cost || ctrl.buildCostBase),
                            sell: formatFaNumber(ctrl.sellRefundBase),
                            mortgage: formatFaNumber(ctrl.mortgageValue),
                            unmortgage: formatFaNumber(ctrl.unmortgageCost)
                          })
                        : t('mobile.board.assetCostSummarySimple', {
                            mortgage: formatFaNumber(ctrl.mortgageValue),
                            unmortgage: formatFaNumber(ctrl.unmortgageCost)
                          })}
                    </Text>
                    {ctrl.build.visible && ctrl.build.kavehDiscount > 0 ? (
                      <Text style={[styles.kavehText, { color: palette.accent }]}>
                        {t('mobile.board.kavehDiscountNote', { discount: formatFaNumber(ctrl.build.kavehDiscount) })}
                      </Text>
                    ) : null}
                    <View style={styles.assetActions}>
                      {ctrl.build.visible ? (
                        <GoldButton
                          label={t(
                            ctrl.build.isFortressUpgrade
                              ? 'mobile.board.buildFortress'
                              : 'mobile.board.buildCaravanserai',
                            { cost: formatFaNumber(ctrl.build.cost) }
                          )}
                          onPress={() => onIntent({ type: 'BUILD', tileId: tile.id })}
                          disabled={!ctrl.build.enabled || isSpectator}
                          compact
                        />
                      ) : null}
                      {ctrl.sell.visible ? (
                        <GoldButton
                          label={t('mobile.board.sellBuilding', { refund: formatFaNumber(ctrl.sell.refund) })}
                          onPress={() => onIntent({ type: 'SELL_BUILDING', tileId: tile.id })}
                          disabled={!ctrl.sell.enabled || isSpectator}
                          compact
                          variant="danger"
                        />
                      ) : null}
                      <GoldButton
                        label={t(
                          ctrl.mortgage.isMortgaged
                            ? 'mobile.board.unmortgageAction'
                            : 'mobile.board.mortgageAction',
                          { amount: formatFaNumber(ctrl.mortgage.amount) }
                        )}
                        onPress={() => onIntent({ type: 'TOGGLE_MORTGAGE', tileId: tile.id })}
                        disabled={!ctrl.mortgage.enabled || isSpectator}
                        compact
                        variant="secondary"
                      />
                    </View>
                    {reasonKey && isMyTurn ? (
                      <Text style={[styles.hintText, { color: palette.goldBright }]}>
                        {td(reasonKey, undefined, '')}
                      </Text>
                    ) : null}
                  </View>
                );
              })
            )}
          </View>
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
  assetMeta: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  assetName: { fontSize: 12.5, fontWeight: '800' },
  assetLevel: { fontSize: 11 },
  costLine: { fontSize: 10.5, lineHeight: 15 },
  kavehText: { fontSize: 10.5, fontWeight: '700' },
  balanceText: { fontSize: 12, fontWeight: '900' },
  hintText: { fontSize: 10.5, fontWeight: '700' },
  assetActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  logLine: { fontSize: 11.5, lineHeight: 17 },
  emojiRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 }
});
