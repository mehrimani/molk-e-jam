import React from 'react';
import type { GameState, PlayerState } from '@molk/contracts';
import { TILES, TOKENS } from '@molk/game-data';
import { TOKEN_ASSET_KEYS } from '@molk/assets';
import { toFa } from '@molk/theme';
import { t } from '@molk/i18n';
import { getDiceBadgeDisplay, getFrameBadgeDisplay } from '../../treasury/api/treasuryClient';
import { getPlayerPresenceBadge } from './boardDisplayHelpers';

export interface PlayersListHudCardProps {
  players: PlayerState[];
  pacts: GameState['pacts'];
  activeId: string;
  humanId: string;
  assetUrls: Record<string, string>;
  mutedPlayerIds: Record<string, boolean>;
  onToggleMute: (playerId: string) => void;
}

export const PlayersListHudCard: React.FC<PlayersListHudCardProps> = ({
  players,
  pacts,
  activeId,
  humanId,
  assetUrls,
  mutedPlayerIds,
  onToggleMute
}) => {
  return (
    <div className="tazhib-card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="flex-between">
        <div className="gold-text" style={{ fontSize: 12.5, fontWeight: 900 }}>
          {t('board.players.title')}
        </div>
        <span className="muted-sm">{t('board.players.activeCount', { count: toFa(players.filter((p) => !p.bankrupt).length) })}</span>
      </div>
      {players.map((p) => {
        const tok = TOKENS.find((t) => t.id === p.tokenId) || TOKENS[0];
        const tokArt = assetUrls[TOKEN_ASSET_KEYS[p.tokenId]];
        const isAct = p.id === activeId;
        const tileHere = TILES[p.position]?.name || '';
        const presence = getPlayerPresenceBadge(p);
        const diceBadge = getDiceBadgeDisplay(p.cosmetics?.diceSkinId);
        const frameBadge = getFrameBadgeDisplay(p.cosmetics?.frameId);
        const hasPactWithHuman = pacts.some(
          (pact) =>
            pact.roundsRemaining > 0 &&
            ((pact.p1 === humanId && pact.p2 === p.id) || (pact.p1 === p.id && pact.p2 === humanId))
        );
        return (
          <div
            key={p.id}
            className="flex-between"
            style={{
              padding: '9px 10px',
              borderRadius: 12,
              background: isAct ? 'var(--accent-glow-faint)' : 'rgba(255,255,255,0.03)',
              border: isAct ? '1px solid var(--accent-glow-soft)' : '1px solid rgba(255,255,255,0.06)',
              opacity: p.bankrupt ? 0.45 : 1
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
              {tokArt ? (
                <img
                  src={tokArt}
                  alt={tok.name}
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: '50%',
                    objectFit: 'cover',
                    border: `2px solid ${frameBadge.color}`,
                    boxShadow: isAct ? `0 0 10px ${frameBadge.color}` : 'none',
                    flexShrink: 0
                  }}
                />
              ) : (
                <span>{tok.symbol}</span>
              )}
              <div style={{ minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 5, minWidth: 0, flexWrap: 'wrap' }}>
                  <span
                    style={{
                      fontSize: 12,
                      fontWeight: isAct ? 800 : 700,
                      color: isAct ? '#fff' : '#e2e8f0',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis'
                    }}
                  >
                    {p.name.replace(t('board.common.aiSuffix'), '')}
                  </span>
                  {hasPactWithHuman && (
                    <span title={t('board.players.activePactTitle')} style={{ fontSize: 11 }}>
                      🤝
                    </span>
                  )}
                  <span
                    title={presence.label}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      padding: '1px 6px',
                      borderRadius: 999,
                      fontSize: 9.5,
                      fontWeight: 700,
                      background: presence.bg,
                      color: presence.color,
                      flexShrink: 0
                    }}
                  >
                    <span
                      style={{
                        width: 6,
                        height: 6,
                        borderRadius: '50%',
                        background: presence.dotColor
                      }}
                    />
                    {presence.label}
                  </span>
                  {p.cosmetics && (
                    <span
                      title={t('board.players.cosmeticsTitle', { dice: diceBadge.labelFa, frame: frameBadge.labelFa })}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        padding: '1px 6px',
                        borderRadius: 999,
                        fontSize: 9,
                        fontWeight: 700,
                        background: 'rgba(255,255,255,0.06)',
                        border: `1px solid ${diceBadge.color}55`,
                        color: diceBadge.color,
                        flexShrink: 0
                      }}
                    >
                      🎲 {diceBadge.labelFa}
                    </span>
                  )}
                </div>
                <div style={{ fontSize: 10, color: isAct ? 'var(--accent-glow)' : '#94a3b8' }}>
                  {t('board.players.tileLabel', { name: tileHere })}
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
              {p.id !== humanId && (
                <button
                  type="button"
                  onClick={() => onToggleMute(p.id)}
                  title={mutedPlayerIds[p.id] ? t('board.players.unmuteTitle') : t('board.players.muteTitle')}
                  aria-label={mutedPlayerIds[p.id] ? t('board.players.unmuteAria') : t('board.players.muteAria')}
                  style={{
                    background: mutedPlayerIds[p.id] ? 'rgba(239,68,68,0.18)' : 'rgba(255,255,255,0.06)',
                    border: mutedPlayerIds[p.id]
                      ? '1px solid rgba(239,68,68,0.5)'
                      : '1px solid rgba(255,255,255,0.14)',
                    borderRadius: 999,
                    padding: '2px 6px',
                    fontSize: 11,
                    cursor: 'pointer',
                    color: mutedPlayerIds[p.id] ? '#fca5a5' : '#cbd5e1'
                  }}
                >
                  {mutedPlayerIds[p.id] ? '🔇' : '🔊'}
                </button>
              )}
              <span style={{ fontSize: 12, fontWeight: 900, color: '#fde68a' }}>
                {toFa(p.money)}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
};
