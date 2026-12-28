import React from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { COLOR_GROUPS, TILES, TOKENS, type TileDef } from '@molk/game-data';
import type { GameState } from '@molk/contracts';
import { TILE_ASSET_KEYS, TOKEN_ASSET_KEYS } from '@molk/assets';
import { COLORS, THEMES, toFa, type ThemePalette } from '@molk/theme';
import { currentPlayer } from '@molk/engine';

interface Props {
  state: GameState;
  boardSize: number;
  selectedTileId: number;
  assetUrls: Record<string, string>;
  theme?: ThemePalette;
  onSelectTile: (tileId: number) => void;
  centerContent: React.ReactNode;
}

const TOP_IDS = [20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30];
const BOTTOM_IDS = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0];
const LEFT_IDS = [19, 18, 17, 16, 15, 14, 13, 12, 11];
const RIGHT_IDS = [31, 32, 33, 34, 35, 36, 37, 38, 39];

function tileIcon(tile: TileDef): string {
  switch (tile.type) {
    case 'go': return '☀️';
    case 'jail': return '⛓️';
    case 'free': return '🛡️';
    case 'go_jail': return '🕳️';
    case 'chance': return '🕊️';
    case 'chest': return '📜';
    case 'tax': return '⚖️';
    case 'railroad': return '🐎';
    case 'utility': return tile.id === 12 ? '💧' : '🔥';
    default: return tile.isMazandaran ? '🌲' : '';
  }
}

export const GameBoard: React.FC<Props> = ({
  state,
  boardSize,
  selectedTileId,
  assetUrls,
  theme = THEMES.lapis,
  onSelectTile,
  centerContent
}) => {
  const cornerSize = Math.floor(boardSize * 0.13);
  const edgeTrack = boardSize - cornerSize * 2 - 14;
  const stepSize = Math.floor(edgeTrack / 9);
  const activePlayer = currentPlayer(state);

  const boardGlow =
    Platform.OS === 'web'
      ? ({
          boxShadow: `0 28px 64px rgba(0,0,0,0.82), 0 0 44px -10px ${theme.accentSoft}, inset 0 0 22px ${theme.goldDim}`
        } as Record<string, string>)
      : {};

  const renderTile = (tileId: number, width: number, height: number, isCorner = false) => {
    const tile = TILES[tileId];
    const prop = state.properties[tileId];
    const groupInfo = tile.group ? COLOR_GROUPS[tile.group] : null;
    const owner = prop?.ownerId ? state.players.find((p) => p.id === prop.ownerId) : null;
    const ownerToken = owner ? TOKENS.find((t) => t.id === owner.tokenId) : null;
    const playersHere = state.players.filter((p) => !p.bankrupt && p.position === tileId);
    const artKey = TILE_ASSET_KEYS[tileId];
    const artUri = artKey ? assetUrls[artKey] : undefined;
    const isSelected = selectedTileId === tileId;

    return (
      <Pressable
        key={tileId}
        onPress={() => onSelectTile(tileId)}
        style={[
          styles.tile,
          {
            width,
            height,
            backgroundColor: theme.lapisDeep,
            borderColor: isSelected ? theme.accent : theme.cardBorder
          },
          isSelected && styles.tileSelected,
          isSelected &&
            Platform.OS === 'web' &&
            ({ boxShadow: `0 0 18px ${theme.accentSoft}` } as Record<string, string>),
          prop?.mortgaged && styles.tileMortgaged
        ]}
      >
        {artUri && (
          <Image
            source={{ uri: artUri }}
            style={styles.tileBgImg}
            resizeMode="cover"
          />
        )}
        <View style={[styles.tileScrim, { backgroundColor: artUri ? 'rgba(6, 12, 24, 0.56)' : 'rgba(6, 12, 24, 0.28)' }]} />

        {tile.type === 'property' && groupInfo && (
          <View style={[styles.colorBand, { backgroundColor: groupInfo.color }]}>
            {prop && prop.level > 0 && (
              <Text style={styles.buildingText}>
                {prop.level === 5 ? '🏯' : '🏕️'.repeat(prop.level)}
              </Text>
            )}
          </View>
        )}

        <View style={styles.tileInner}>
          <Text
            numberOfLines={2}
            style={[
              styles.tileName,
              isCorner && styles.cornerName
            ]}
          >
            {tile.name}
          </Text>

          {!artUri && tileIcon(tile) ? <Text style={styles.iconText}>{tileIcon(tile)}</Text> : null}

          {(tile.price || tile.amount) && (
            <Text style={[styles.priceTag, { color: theme.goldBright, borderColor: theme.cardBorder }]}>
              {toFa(tile.price || tile.amount || 0)}
            </Text>
          )}
        </View>

        {ownerToken && (
          <View style={[styles.ownerBar, { backgroundColor: ownerToken.color }]} />
        )}

        {playersHere.length > 0 && (
          <View style={styles.tokenLayer}>
            {playersHere.map((pl) => {
              const tok = TOKENS.find((t) => t.id === pl.tokenId) || TOKENS[0];
              const tokArt = assetUrls[TOKEN_ASSET_KEYS[pl.tokenId]];
              const isAct = pl.id === activePlayer.id;
              return (
                <View
                  key={pl.id}
                  style={[
                    styles.tokenChip,
                    { backgroundColor: tok.color, borderColor: isAct ? theme.accent : '#FFFFFF' },
                    isAct && styles.tokenChipActive,
                    isAct &&
                      Platform.OS === 'web' &&
                      ({ boxShadow: `0 0 12px ${theme.accent}` } as Record<string, string>)
                  ]}
                >
                  {tokArt ? (
                    <Image source={{ uri: tokArt }} style={styles.tokenImg} resizeMode="cover" />
                  ) : (
                    <Text style={styles.tokenSymbol}>{tok.symbol}</Text>
                  )}
                </View>
              );
            })}
          </View>
        )}
      </Pressable>
    );
  };

  return (
    <View
      style={[
        styles.boardFrame,
        {
          width: boardSize,
          height: boardSize,
          backgroundColor: theme.lapisCard,
          borderColor: theme.goldBright
        },
        boardGlow
      ]}
    >
      {/* Top Tazhib Crown Crest */}
      <View style={[styles.crownCrest, { backgroundColor: theme.lapisDeep, borderColor: theme.goldBright }]}>
        <View style={[styles.crownGem, { backgroundColor: theme.accent }]} />
      </View>

      {/* Top Row: 20..30 */}
      <View style={styles.row}>
        {TOP_IDS.map((id, i) =>
          renderTile(id, i === 0 || i === 10 ? cornerSize : stepSize, cornerSize, i === 0 || i === 10)
        )}
      </View>

      {/* Middle Band */}
      <View style={styles.middleBand}>
        <View style={styles.col}>
          {LEFT_IDS.map((id) => renderTile(id, cornerSize, stepSize))}
        </View>

        <View
          style={[
            styles.centerBox,
            {
              width: stepSize * 9,
              height: stepSize * 9,
              backgroundColor: theme.lapisDeep,
              borderColor: theme.goldBright
            }
          ]}
        >
          {assetUrls.board_center && (
            <Image
              source={{ uri: assetUrls.board_center }}
              style={styles.centerArt}
              resizeMode="cover"
            />
          )}
          <View style={[styles.centerScrim, { backgroundColor: theme.scrimSoft }]} />
          <View style={styles.centerContent}>{centerContent}</View>
        </View>

        <View style={styles.col}>
          {RIGHT_IDS.map((id) => renderTile(id, cornerSize, stepSize))}
        </View>
      </View>

      {/* Bottom Row: 10..0 */}
      <View style={styles.row}>
        {BOTTOM_IDS.map((id, i) =>
          renderTile(id, i === 0 || i === 10 ? cornerSize : stepSize, cornerSize, i === 0 || i === 10)
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  boardFrame: {
    borderRadius: 20,
    borderWidth: 2,
    padding: 6,
    justifyContent: 'space-between',
    alignItems: 'center',
    direction: 'ltr',
    position: 'relative'
  },
  crownCrest: {
    position: 'absolute',
    top: -10,
    alignSelf: 'center',
    zIndex: 25,
    width: 72,
    height: 18,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center'
  },
  crownGem: {
    width: 10,
    height: 10,
    borderRadius: 2,
    transform: [{ rotate: '45deg' }]
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center'
  },
  middleBand: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center'
  },
  col: {
    flexDirection: 'column',
    alignItems: 'center'
  },
  tile: {
    borderWidth: 0.9,
    borderRadius: 5,
    overflow: 'hidden',
    position: 'relative',
    justifyContent: 'space-between'
  },
  tileSelected: {
    borderWidth: 2,
    zIndex: 12
  },
  tileMortgaged: {
    opacity: 0.62
  },
  tileBgImg: {
    ...StyleSheet.absoluteFillObject
  },
  tileScrim: {
    ...StyleSheet.absoluteFillObject
  },
  colorBand: {
    height: 9,
    width: '100%',
    justifyContent: 'center',
    alignItems: 'center'
  },
  buildingText: {
    fontSize: 7.5
  },
  tileInner: {
    flex: 1,
    padding: 2,
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  tileName: {
    fontSize: 8,
    fontWeight: '800',
    textAlign: 'center',
    lineHeight: 10,
    color: '#FFF8E7'
  },
  cornerName: {
    fontSize: 9.5,
    color: COLORS.goldBright
  },
  iconText: { fontSize: 12 },
  priceTag: {
    fontSize: 7.5,
    fontWeight: '800',
    backgroundColor: 'rgba(6, 12, 24, 0.78)',
    borderWidth: 0.5,
    paddingHorizontal: 3.5,
    borderRadius: 99
  },
  ownerBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 3.5
  },
  tokenLayer: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 2
  },
  tokenChip: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.8,
    justifyContent: 'center',
    alignItems: 'center'
  },
  tokenChipActive: {
    transform: [{ scale: 1.18 }]
  },
  tokenSymbol: { fontSize: 10.5 },
  tokenImg: { width: '100%', height: '100%', borderRadius: 10 },
  centerBox: {
    borderWidth: 1.6,
    borderRadius: 12,
    overflow: 'hidden',
    position: 'relative'
  },
  centerArt: {
    ...StyleSheet.absoluteFillObject,
    opacity: 0.44
  },
  centerScrim: {
    ...StyleSheet.absoluteFillObject
  },
  centerContent: {
    flex: 1,
    padding: 10,
    justifyContent: 'space-between'
  }
});
