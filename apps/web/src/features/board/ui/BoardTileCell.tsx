import React from 'react';
import type { GameState, PlayerState } from '@molk/contracts';
import { COLOR_GROUPS, TOKENS, type TileDef } from '@molk/game-data';
import { TILE_ASSET_KEYS, TOKEN_ASSET_KEYS } from '@molk/assets';
import { toFa } from '@molk/theme';
import { t } from '@molk/i18n';
import { getTileGridPos } from '../lib/boardLayout';
import { tileEmoji } from './boardDisplayHelpers';

export interface BoardTileCellProps {
  tile: TileDef;
  prop: GameState['properties'][number] | undefined;
  players: PlayerState[];
  activeId: string;
  assetUrls: Record<string, string>;
  isSelected: boolean;
  onSelectTile: (id: number) => void;
}

export const BoardTileCell: React.FC<BoardTileCellProps> = ({
  tile,
  prop,
  players,
  activeId,
  assetUrls,
  isSelected,
  onSelectTile
}) => {
  const { row, col, isCorner } = getTileGridPos(tile.id);
  const groupInfo = tile.group ? COLOR_GROUPS[tile.group] : null;
  const owner = prop?.ownerId ? players.find((p) => p.id === prop.ownerId) : null;
  const ownerTok = owner ? TOKENS.find((t) => t.id === owner.tokenId) : null;
  const artUri = assetUrls[TILE_ASSET_KEYS[tile.id]];
  const playersHere = players.filter((p) => !p.bankrupt && p.position === tile.id);
  const level = prop?.level ?? 0;

  return (
    <button
      type="button"
      onClick={() => onSelectTile(tile.id)}
      className={`b-tile ${isSelected ? 'selected' : ''} ${isCorner ? 'b-tile-corner' : ''} ${prop?.mortgaged ? 'mortgaged' : ''}`}
      style={{ gridRow: row, gridColumn: col }}
      title={owner ? t('board.tile.titleWithOwner', { name: tile.name, owner: owner.name }) : tile.name}
    >
      {artUri && <img src={artUri} alt="" className="b-tile-img" />}
      <div className="b-tile-scrim" />

      {tile.type === 'property' && groupInfo && (
        <div className="b-tile-band" style={{ background: groupInfo.color }} />
      )}

      {/* Caravanserai (1-4) & Royal Fortress (5) markers */}
      {level > 0 && (
        <div
          className="b-buildings"
          title={
            level === 5
              ? t('board.tile.royalFortress')
              : t('board.tile.caravanseraiCount', { count: toFa(level) })
          }
        >
          {level === 5 ? (
            <span className="b-fortress-badge">🏯</span>
          ) : (
            Array.from({ length: level }).map((_, idx) => (
              <span key={idx} className="b-caravanserai-pip" />
            ))
          )}
        </div>
      )}

      {/* Owner flag badge */}
      {ownerTok && (
        <div
          className="b-owner-flag"
          style={{ background: ownerTok.color }}
          title={t('board.tile.ownerTitle', { owner: owner?.name ?? '' })}
        >
          {ownerTok.symbol}
        </div>
      )}

      {prop?.mortgaged && <span className="b-mortgaged-pill">{t('board.tile.mortgagedPill')}</span>}

      <div className="b-tile-body">
        <span className="b-tile-name">{tile.name}</span>
        {!artUri && <span style={{ fontSize: 10 }}>{tileEmoji(tile)}</span>}
        {(tile.price || tile.amount) && (
          <span className="b-tile-price">{toFa(tile.price || tile.amount || 0)}</span>
        )}
      </div>

      {ownerTok && <div className="b-owner-bar" style={{ background: ownerTok.color }} />}

      {playersHere.length > 0 && (
        <div className="b-tokens">
          {playersHere.map((pl) => {
            const tok = TOKENS.find((t) => t.id === pl.tokenId) || TOKENS[0];
            const tokArt = assetUrls[TOKEN_ASSET_KEYS[pl.tokenId]];
            return (
              <div
                key={pl.id}
                className={`b-tok-chip ${pl.id === activeId ? 'active-tok' : ''}`}
                style={{ background: tok.color }}
              >
                {tokArt ? <img src={tokArt} alt={tok.name} /> : tok.symbol}
              </div>
            );
          })}
        </div>
      )}
    </button>
  );
};
