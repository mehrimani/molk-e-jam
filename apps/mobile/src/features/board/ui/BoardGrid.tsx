import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { TILES } from '@molk/game-data';
import type { GameState } from '@molk/contracts';
import { t } from '@molk/i18n';
import { useAppTheme } from '@/shared/theme/ThemeProvider';
import { formatFaNumber } from '@/shared/lib/persianFormat';
import { GoldButton } from '@/shared/ui';
import {
  BOARD_GRID_SIZE,
  clampBoardZoom,
  computeFocusOffset,
  getTileGridCoord
} from '../lib/boardMath';

export interface BoardGridProps {
  state: GameState;
  selectedTileId: number | null;
  onSelectTile: (tileId: number) => void;
}

export function BoardGrid({ state, selectedTileId, onSelectTile }: BoardGridProps) {
  const { palette } = useAppTheme();
  const { width } = useWindowDimensions();
  const boardSize = Math.min(width - 16, 396);
  const cellSize = boardSize / BOARD_GRID_SIZE;

  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });

  const activePlayer = state.players[state.currentPlayerIndex];

  useEffect(() => {
    if (scale <= 1.05 || !activePlayer) return;
    setOffset(computeFocusOffset(activePlayer.position, boardSize, scale));
  }, [activePlayer?.position, activePlayer, boardSize, scale]);

  const pinchGesture = Gesture.Pinch()
    .onUpdate((e) => {
      setScale(clampBoardZoom(e.scale));
    });

  const panGesture = Gesture.Pan()
    .onChange((e) => {
      if (scale <= 1) return;
      setOffset((prev) => ({ x: prev.x + e.changeX, y: prev.y + e.changeY }));
    });

  const composed = Gesture.Simultaneous(pinchGesture, panGesture);

  function focusActivePawn() {
    const nextScale = scale > 1.3 ? 1 : 1.9;
    setScale(nextScale);
    if (nextScale === 1 || !activePlayer) {
      setOffset({ x: 0, y: 0 });
    } else {
      setOffset(computeFocusOffset(activePlayer.position, boardSize, nextScale));
    }
  }

  return (
    <View style={styles.wrapper}>
      <View
        style={[
          styles.viewport,
          { width: boardSize, height: boardSize, backgroundColor: palette.lapisDeep, borderColor: palette.gold }
        ]}
      >
        <GestureDetector gesture={composed}>
          <View
            style={[
              styles.boardSurface,
              {
                width: boardSize,
                height: boardSize,
                transform: [{ translateX: offset.x }, { translateY: offset.y }, { scale }]
              }
            ]}
          >
            <View
              style={[
                styles.centerBox,
                {
                  top: cellSize,
                  left: cellSize,
                  width: cellSize * 9,
                  height: cellSize * 9,
                  borderColor: palette.cardBorder,
                  backgroundColor: palette.obsidian
                }
              ]}
            >
              <Text style={[styles.brand, { color: palette.goldBright }]}>{t('common.brandName')}</Text>
              <Text style={[styles.diceText, { color: palette.accent }]}>
                {formatFaNumber(state.lastDice[0])} - {formatFaNumber(state.lastDice[1])}
              </Text>
              <Text style={[styles.cycleText, { color: palette.textMuted }]}>
                {t('mobile.board.cycleLabel', { cycle: formatFaNumber(state.cycle) })}
              </Text>
            </View>

            {TILES.map((tile) => {
              const coord = getTileGridCoord(tile.id);
              const prop = state.properties[tile.id];
              const owner = prop?.ownerId ? state.players.find((p) => p.id === prop.ownerId) : undefined;
              const occupants = state.players.filter((p) => !p.bankrupt && p.position === tile.id);
              const isSelected = selectedTileId === tile.id;

              return (
                <Pressable
                  key={tile.id}
                  onPress={() => onSelectTile(tile.id)}
                  style={[
                    styles.cell,
                    {
                      width: cellSize,
                      height: cellSize,
                      left: coord.col * cellSize,
                      top: coord.row * cellSize,
                      backgroundColor: isSelected ? palette.lapisCard : palette.lapisPanel,
                      borderColor: isSelected ? palette.accent : owner ? palette.goldBright : palette.cardBorder
                    }
                  ]}
                >
                  <Text style={[styles.tileNum, { color: palette.textMuted }]} numberOfLines={1}>
                    {formatFaNumber(tile.id)}
                  </Text>
                  {prop && prop.level > 0 ? (
                    <Text style={[styles.levelDot, { color: palette.goldBright }]}>
                      {formatFaNumber(prop.level)}
                    </Text>
                  ) : null}
                  {occupants.length > 0 ? (
                    <View style={styles.pawnRow}>
                      {occupants.slice(0, 4).map((p, idx) => (
                        <View
                          key={p.id}
                          style={[
                            styles.pawnDot,
                            {
                              backgroundColor:
                                idx === 0 ? palette.accent : idx === 1 ? palette.goldBright : palette.crimsonBright
                            }
                          ]}
                        />
                      ))}
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        </GestureDetector>
      </View>

      <View style={styles.zoomBar}>
        <GoldButton
          label={t('mobile.board.zoomOut')}
          onPress={() => {
            const next = clampBoardZoom(scale - 0.35);
            setScale(next);
            if (next === 1) setOffset({ x: 0, y: 0 });
          }}
          compact
          variant="secondary"
        />
        <GoldButton
          label={t('mobile.board.autoFocus')}
          onPress={focusActivePawn}
          compact
          variant="accent"
        />
        <GoldButton
          label={t('mobile.board.zoomIn')}
          onPress={() => setScale(clampBoardZoom(scale + 0.35))}
          compact
          variant="secondary"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { alignItems: 'center', gap: 8 },
  viewport: { borderWidth: 2, borderRadius: 12, overflow: 'hidden' },
  boardSurface: { position: 'relative' },
  centerBox: {
    position: 'absolute',
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6
  },
  brand: { fontSize: 18, fontWeight: '900' },
  diceText: { fontSize: 22, fontWeight: '900' },
  cycleText: { fontSize: 11, fontWeight: '700' },
  cell: {
    position: 'absolute',
    borderWidth: 0.7,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 1
  },
  tileNum: { fontSize: 7.5, fontWeight: '800' },
  levelDot: { fontSize: 7.5, fontWeight: '900' },
  pawnRow: { flexDirection: 'row', gap: 1, flexWrap: 'wrap', justifyContent: 'center' },
  pawnDot: { width: 6, height: 6, borderRadius: 3 },
  zoomBar: { flexDirection: 'row', gap: 8 }
});
