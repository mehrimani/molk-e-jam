import React from 'react';
import type { GameState, PlayerIntent } from '@molk/contracts';
import { COLOR_GROUPS, TILES } from '@molk/game-data';
import { TILE_ASSET_KEYS } from '@molk/assets';
import { toFa } from '@molk/theme';
import { t } from '@molk/i18n';
import { NavCrestSvg } from '../../../../shared/ui/TazhibSvgs';
import type { TurnCountdownView } from '../../lib/boardLayout';
import { CountdownBar } from './CountdownBar';

export interface AuctionModalProps {
  state: GameState;
  auction: NonNullable<GameState['auction']>;
  assetUrls: Record<string, string>;
  countdown: TurnCountdownView;
  onSendIntent: (intent: PlayerIntent) => void;
}

export const AuctionModal: React.FC<AuctionModalProps> = ({
  state,
  auction,
  assetUrls,
  countdown,
  onSendIntent
}) => {
  const tile = TILES[auction.tileId];
  const group = tile.group ? COLOR_GROUPS[tile.group] : null;
  const bidder = state.players.find((p) => p.id === auction.eligibleIds[auction.turnCursor])!;
  const leader = auction.highestBidderId
    ? state.players.find((p) => p.id === auction.highestBidderId)
    : null;
  const minNext = auction.highestBid === 0 ? 10 : auction.highestBid + 10;
  const tileArt = assetUrls[TILE_ASSET_KEYS[tile.id]];

  return (
    <div className="modal-backdrop">
      <div className="tazhib-card modal-panel" style={{ maxWidth: 500 }}>
        <NavCrestSvg width={108} height={18} />
        <CountdownBar countdown={countdown} label={t('modals.auction.countdownLabel')} />

        <div
          className="persian-arch"
          style={{
            position: 'relative',
            height: 112,
            overflow: 'hidden',
            border: `2px solid ${group?.color || 'var(--gold)'}`,
            marginBottom: 12
          }}
        >
          {tileArt && (
            <img src={tileArt} alt={tile.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          )}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: 'linear-gradient(to top, rgba(0,0,0,0.92), rgba(0,0,0,0.25))'
            }}
          />
          <div style={{ position: 'absolute', bottom: 8, right: 12, left: 12, textAlign: 'right' }}>
            <div style={{ fontSize: 10, color: 'var(--accent-glow)', fontWeight: 700 }}>
              {t('modals.auction.baseValue', { price: toFa(tile.price || 0) })}
            </div>
            <div className="gold-text" style={{ fontSize: 18, fontWeight: 900 }}>
              {tile.name}
            </div>
          </div>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 8,
            marginBottom: 12
          }}
        >
          <div className="deed-stat-box">
            <div className="muted-sm">{t('modals.auction.highestBidLabel')}</div>
            <div className="gold-text" style={{ fontSize: 18, fontWeight: 900 }}>
              {t('modals.auction.goldShort', { value: toFa(auction.highestBid) })}
            </div>
            <div style={{ fontSize: 10.5, color: '#cbd5e1' }}>
              {leader ? leader.name.replace(t('board.common.aiSuffix'), '') : t('modals.auction.noBidsYet')}
            </div>
          </div>
          <div className="deed-stat-box highlight">
            <div className="muted-sm">{t('modals.auction.turnLabel')}</div>
            <div style={{ fontSize: 14, fontWeight: 900, color: '#fff', marginTop: 2 }}>
              {bidder.name.replace(t('board.common.aiSuffix'), '')}
            </div>
            <div style={{ fontSize: 11, color: '#fde68a' }}>
              {t('modals.auction.balanceLabel', { amount: toFa(bidder.money) })}
            </div>
          </div>
        </div>

        {/* Bidder queue status chips */}
        <div className="flex-center" style={{ flexWrap: 'wrap', gap: 6, marginBottom: 14 }}>
          {auction.eligibleIds.map((pid, idx) => {
            const pl = state.players.find((p) => p.id === pid);
            if (!pl) return null;
            const passed = auction.passedIds.includes(pid);
            const isTurn = idx === auction.turnCursor;
            return (
              <span
                key={pid}
                style={{
                  padding: '3px 10px',
                  borderRadius: 999,
                  fontSize: 10.5,
                  fontWeight: 800,
                  opacity: passed ? 0.45 : 1,
                  textDecoration: passed ? 'line-through' : 'none',
                  background: isTurn ? 'var(--accent-glow-faint)' : 'rgba(255,255,255,0.05)',
                  border: isTurn ? '1px solid var(--accent-glow)' : '1px solid rgba(255,255,255,0.14)',
                  color: isTurn ? '#fff' : '#cbd5e1'
                }}
              >
                {pl.name.replace(t('board.common.aiSuffix'), '').replace(t('board.common.youSuffix'), '')}
              </span>
            );
          })}
        </div>

        {!bidder.isAI ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="flex-center" style={{ flexWrap: 'wrap', gap: 8 }}>
              {[minNext, minNext + 15, minNext + 40].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  disabled={bidder.money < amt}
                  className="cta-luminous"
                  style={{
                    padding: '9px 16px',
                    borderRadius: 999,
                    fontSize: 12,
                    opacity: bidder.money < amt ? 0.4 : 1
                  }}
                  onClick={() => onSendIntent({ type: 'PLACE_BID', playerId: bidder.id, amount: amt })}
                >
                  {t('modals.auction.bidButton', { amount: toFa(amt) })}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="btn-crimson"
              style={{ padding: '9px 18px', borderRadius: 999, fontSize: 12 }}
              onClick={() => onSendIntent({ type: 'PASS_BID', playerId: bidder.id })}
            >
              {t('modals.auction.passButton')}
            </button>
          </div>
        ) : (
          <div className="muted-sm" style={{ padding: '6px 0' }}>
            {t('modals.auction.waitingFor', { name: bidder.name })}
          </div>
        )}
      </div>
    </div>
  );
};
