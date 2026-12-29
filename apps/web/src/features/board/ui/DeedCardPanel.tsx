import React, { useMemo } from 'react';
import type { GameState, PlayerIntent, PlayerState } from '@molk/contracts';
import { COLOR_GROUPS, TILES } from '@molk/game-data';
import { canBuildOnTile } from '@molk/engine';
import { TILE_ASSET_KEYS } from '@molk/assets';
import { toFa } from '@molk/theme';
import { t } from '@molk/i18n';
import { getDeedRentSchedule } from '../lib/boardLayout';

export interface DeedCardPanelProps {
  state: GameState;
  active: PlayerState;
  selectedTileId: number;
  assetUrls: Record<string, string>;
  onSendIntent: (intent: PlayerIntent) => void;
  onOpenManage: () => void;
}

export const DeedCardPanel: React.FC<DeedCardPanelProps> = ({
  state,
  active,
  selectedTileId,
  assetUrls,
  onSendIntent,
  onOpenManage
}) => {
  const selectedTile = TILES[selectedTileId] || TILES[39];
  const selectedProp = state.properties[selectedTile.id];
  const selectedGroup = selectedTile.group ? COLOR_GROUPS[selectedTile.group] : null;
  const selectedArt = assetUrls[TILE_ASSET_KEYS[selectedTile.id]] || assetUrls.tile_39_persepolis;
  const deedSchedule = useMemo(() => getDeedRentSchedule(selectedTile), [selectedTile]);
  const selectedBuildCheck = useMemo(
    () => canBuildOnTile(state, active.id, selectedTile.id),
    [state, active.id, selectedTile.id]
  );
  const canQuickActOnSelected =
    !active.isAI && (state.phase === 'pre_roll' || state.phase === 'post_action' || state.phase === 'debt');
  const selectedOwnedByActive = selectedProp?.ownerId === active.id;

  return (
    <div className="tazhib-card" style={{ padding: 16, overflow: 'hidden' }}>
      <div className="flex-between" style={{ marginBottom: 8 }}>
        <span style={{ fontSize: 10.5, fontWeight: 700, color: 'rgba(252,211,77,0.9)' }}>
          {t('board.deed.header', { id: toFa(selectedTile.id) })}
        </span>
        {deedSchedule.isSafeZone && (
          <span
            style={{
              fontSize: 10,
              fontWeight: 800,
              padding: '2px 8px',
              borderRadius: 999,
              background: 'rgba(34,197,94,0.18)',
              color: '#86efac',
              border: '1px solid rgba(34,197,94,0.35)'
            }}
          >
            {t('board.deed.safeZoneBadge')}
          </span>
        )}
      </div>

      {selectedGroup && (
        <div
          style={{
            height: 6,
            borderRadius: 999,
            background: selectedGroup.color,
            marginBottom: 8,
            boxShadow: `0 0 12px ${selectedGroup.color}`
          }}
        />
      )}

      <div
        className="persian-arch"
        style={{
          position: 'relative',
          height: 170,
          overflow: 'hidden',
          border: `2px solid ${selectedGroup?.color || 'rgba(252,211,77,0.58)'}`,
          boxShadow: '0 0 24px -4px var(--gold-soft)'
        }}
      >
        {selectedArt && (
          <img
            src={selectedArt}
            alt={selectedTile.name}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        )}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'linear-gradient(to top, rgba(0,0,0,0.92), transparent 65%)'
          }}
        />
        <div style={{ position: 'absolute', bottom: 10, right: 12, left: 12 }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--accent-glow)' }}>
            {selectedGroup ? selectedGroup.name : t('board.deed.mythicRealm')}
          </div>
          <div className="gold-text" style={{ fontSize: 18, fontWeight: 900 }}>
            {selectedTile.name}
          </div>
        </div>
      </div>

      <p style={{ fontSize: 11.5, color: '#cbd5e1', lineHeight: 1.75, margin: '10px 0' }}>
        {selectedTile.lore}
      </p>

      {/* Full Rent Table */}
      {deedSchedule.rows.length > 0 && (
        <div className="deed-rent-table" aria-label={t('board.deed.rentTableAria')}>
          <div className="deed-rent-title">{t('board.deed.rentTableTitle')}</div>
          {deedSchedule.rows.map((row) => {
            const isCurrentLevel =
              deedSchedule.kind === 'property' &&
              selectedProp?.ownerId &&
              row.level !== undefined &&
              row.level === selectedProp.level;
            return (
              <div
                key={row.label}
                className={`deed-rent-row ${isCurrentLevel ? 'active-tier' : ''}`}
              >
                <span>{row.label}</span>
                <span style={{ fontWeight: 800, color: isCurrentLevel ? 'var(--accent-glow)' : '#fde68a' }}>
                  {toFa(row.valueText)}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* Price / Build Cost / Mortgage grid */}
      {(deedSchedule.price || deedSchedule.buildCost || deedSchedule.mortgage) && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 8,
            textAlign: 'center',
            margin: '10px 0'
          }}
        >
          {deedSchedule.price !== null && (
            <div className="deed-stat-box">
              <div className="muted-sm">
                {selectedTile.type === 'tax'
                  ? t('board.deed.taxAmountLabel')
                  : t('board.deed.buyPriceLabel')}
              </div>
              <div style={{ fontSize: 14, fontWeight: 900, color: '#fde68a', marginTop: 2 }}>
                {t('board.deed.goldValue', { value: toFa(deedSchedule.price) })}
              </div>
            </div>
          )}
          {deedSchedule.buildCost !== null && (
            <div className="deed-stat-box highlight">
              <div style={{ fontSize: 10, color: 'var(--accent-glow)' }}>
                {t('board.deed.buildCostLabel')}
              </div>
              <div style={{ fontSize: 14, fontWeight: 900, color: '#fff', marginTop: 2 }}>
                {t('board.deed.goldValue', { value: toFa(deedSchedule.buildCost) })}
              </div>
            </div>
          )}
          {deedSchedule.mortgage !== null && (
            <div className="deed-stat-box">
              <div className="muted-sm">{t('board.deed.mortgageLabel')}</div>
              <div style={{ fontSize: 13, fontWeight: 800, color: '#e2e8f0', marginTop: 2 }}>
                {t('board.deed.goldValue', { value: toFa(deedSchedule.mortgage) })}
              </div>
            </div>
          )}
          {deedSchedule.unmortgageStandard !== null && (
            <div className="deed-stat-box">
              <div className="muted-sm">{t('board.deed.unmortgageLabel')}</div>
              <div style={{ fontSize: 13, fontWeight: 800, color: '#e2e8f0', marginTop: 2 }}>
                {t('board.deed.goldValue', { value: toFa(deedSchedule.unmortgageStandard) })}
              </div>
            </div>
          )}
        </div>
      )}

      {selectedProp && (
        <div
          className="flex-between"
          style={{
            fontSize: 11.5,
            color: '#fde68a',
            fontWeight: 700,
            marginBottom: 10,
            padding: '6px 10px',
            borderRadius: 10,
            background: 'rgba(255,255,255,0.04)'
          }}
        >
          <span>
            {t('board.deed.ownerLine', {
              owner: selectedProp.ownerId
                ? (state.players
                    .find((p) => p.id === selectedProp.ownerId)
                    ?.name.replace(t('board.common.aiSuffix'), '') ?? '')
                : t('board.deed.unowned')
            })}
          </span>
          {selectedTile.type === 'property' && (
            <span style={{ color: 'var(--accent-glow)' }}>
              {selectedProp.level === 5
                ? t('board.deed.fortressStatus')
                : selectedProp.level > 0
                  ? t('board.deed.caravanseraiStatus', { count: toFa(selectedProp.level) })
                  : selectedProp.mortgaged
                    ? t('board.deed.mortgagedStatus')
                    : t('board.deed.noBuildingStatus')}
            </span>
          )}
        </div>
      )}

      {/* Contextual Deed Actions */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {selectedOwnedByActive && canQuickActOnSelected && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
            {selectedTile.type === 'property' && (
              <button
                type="button"
                disabled={!selectedBuildCheck.ok}
                onClick={() => onSendIntent({ type: 'BUILD', tileId: selectedTile.id })}
                className="cta-luminous"
                style={{
                  padding: '8px 10px',
                  borderRadius: 12,
                  fontSize: 11,
                  opacity: selectedBuildCheck.ok ? 1 : 0.4
                }}
              >
                {selectedProp.level === 4
                  ? t('board.deed.buildFortress')
                  : t('board.deed.buildCaravanserai')}
              </button>
            )}
            <button
              type="button"
              onClick={() => onSendIntent({ type: 'TOGGLE_MORTGAGE', tileId: selectedTile.id })}
              className="btn-ghost-gold"
              style={{ padding: '8px 10px', borderRadius: 12, fontSize: 11 }}
            >
              {selectedProp.mortgaged
                ? t('board.deed.unmortgageButton')
                : t('board.deed.mortgageButton')}
            </button>
            {selectedTile.type === 'property' && selectedProp.level > 0 && (
              <button
                type="button"
                onClick={() => onSendIntent({ type: 'SELL_BUILDING', tileId: selectedTile.id })}
                className="btn-crimson"
                style={{ gridColumn: '1 / -1', padding: '7px 10px', borderRadius: 12, fontSize: 11 }}
              >
                {t('board.deed.sellBuildingButton', {
                  value: toFa(Math.floor((selectedTile.buildCost || 0) / 2))
                })}
              </button>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={onOpenManage}
          className="cta-luminous"
          style={{ width: '100%', padding: '9px 14px', borderRadius: 12, fontSize: 11.5 }}
        >
          {t('board.deed.manageAllButton')}
        </button>
      </div>
    </div>
  );
};
