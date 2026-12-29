import React, { useEffect, useMemo, useState } from 'react';
import type { GameState, PlayerIntent, PlayerState } from '@molk/contracts';
import { TILES } from '@molk/game-data';
import { toFa } from '@molk/theme';
import { t } from '@molk/i18n';
import { NavCrestSvg } from '../../../../shared/ui/TazhibSvgs';

export interface TradeAndPactModalProps {
  state: GameState;
  active: PlayerState;
  onClose: () => void;
  onSendIntent: (intent: PlayerIntent) => void;
}

export const TradeAndPactModal: React.FC<TradeAndPactModalProps> = ({
  state,
  active,
  onClose,
  onSendIntent
}) => {
  const tradePartners = useMemo(
    () => state.players.filter((p) => !p.bankrupt && p.id !== active.id),
    [state.players, active.id]
  );
  const [tradeTab, setTradeTab] = useState<'trade' | 'pact'>('trade');
  const [partnerId, setPartnerId] = useState<string>('');
  const [offerMoney, setOfferMoney] = useState<number>(0);
  const [requestMoney, setRequestMoney] = useState<number>(0);
  const [offerTileIds, setOfferTileIds] = useState<number[]>([]);
  const [requestTileIds, setRequestTileIds] = useState<number[]>([]);

  useEffect(() => {
    if (tradePartners.length > 0 && !tradePartners.some((p) => p.id === partnerId)) {
      setPartnerId(tradePartners[0].id);
      setOfferTileIds([]);
      setRequestTileIds([]);
      setOfferMoney(0);
      setRequestMoney(0);
    }
  }, [tradePartners, partnerId]);

  const toggleId = (list: number[], id: number, setter: (next: number[]) => void) => {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  const selectedPartner = tradePartners.find((p) => p.id === partnerId) || tradePartners[0] || null;
  const myTradeableTiles = useMemo(
    () =>
      TILES.filter(
        (t) => state.properties[t.id]?.ownerId === active.id && (state.properties[t.id]?.level ?? 0) === 0
      ),
    [state.properties, active.id]
  );
  const partnerTradeableTiles = useMemo(
    () =>
      selectedPartner
        ? TILES.filter(
            (t) =>
              state.properties[t.id]?.ownerId === selectedPartner.id && (state.properties[t.id]?.level ?? 0) === 0
          )
        : [],
    [state.properties, selectedPartner]
  );

  const canSubmitTrade =
    Boolean(selectedPartner) &&
    offerMoney >= 0 &&
    requestMoney >= 0 &&
    offerMoney <= active.money &&
    selectedPartner !== null &&
    requestMoney <= selectedPartner.money &&
    (offerMoney > 0 || requestMoney > 0 || offerTileIds.length > 0 || requestTileIds.length > 0);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="tazhib-card modal-panel"
        style={{ maxWidth: 620, textAlign: 'right' }}
        onClick={(e) => e.stopPropagation()}
      >
        <NavCrestSvg width={108} height={18} />
        <div className="flex-between" style={{ marginBottom: 12 }}>
          <h3 className="gold-text" style={{ margin: 0 }}>
            {t('modals.trade.title')}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="btn-ghost-gold"
            style={{ padding: '5px 12px', borderRadius: 999, fontSize: 11 }}
          >
            {t('modals.trade.closeButton')}
          </button>
        </div>

        <div className="flex-center" style={{ justifyContent: 'flex-start', marginBottom: 14 }}>
          <button
            type="button"
            className={`nav-tab ${tradeTab === 'trade' ? 'active' : ''}`}
            onClick={() => setTradeTab('trade')}
          >
            {t('modals.trade.tabTrade')}
          </button>
          <button
            type="button"
            className={`nav-tab ${tradeTab === 'pact' ? 'active' : ''}`}
            onClick={() => setTradeTab('pact')}
          >
            {t('modals.trade.tabPact', { count: toFa(state.pacts.length) })}
          </button>
        </div>

        {tradeTab === 'trade' ? (
          <>
            <div style={{ marginBottom: 12 }}>
              <label style={{ fontSize: 11, color: '#cbd5e1', display: 'block', marginBottom: 6 }}>
                {t('modals.trade.partnerLabel')}
              </label>
              <div className="flex-center" style={{ justifyContent: 'flex-start', flexWrap: 'wrap', gap: 6 }}>
                {tradePartners.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className={`nav-tab ${selectedPartner?.id === p.id ? 'active' : ''}`}
                    onClick={() => {
                      setPartnerId(p.id);
                      setRequestTileIds([]);
                      setRequestMoney(0);
                    }}
                  >
                    {t('modals.trade.partnerChip', {
                      name: p.name.replace(t('board.common.aiSuffix'), ''),
                      money: toFa(p.money)
                    })}
                  </button>
                ))}
              </div>
            </div>

            {selectedPartner && (
              <div className="trade-grid">
                {/* My Offer */}
                <div className="trade-column">
                  <div className="gold-text" style={{ fontSize: 12, fontWeight: 900, marginBottom: 6 }}>
                    {t('modals.trade.yourOfferHeader', {
                      name: active.name.replace(t('board.common.youSuffix'), '')
                    })}
                  </div>
                  <label style={{ fontSize: 11, color: '#cbd5e1', display: 'block', marginBottom: 6 }}>
                    {t('modals.trade.goldMaxLabel', { max: toFa(active.money) })}
                    <input
                      type="number"
                      min={0}
                      max={active.money}
                      step={10}
                      value={offerMoney}
                      onChange={(e) => setOfferMoney(Math.max(0, Number(e.target.value) || 0))}
                      className="tazhib-input"
                    />
                  </label>
                  <div className="trade-tile-list">
                    {myTradeableTiles.length === 0 ? (
                      <div className="muted-sm">{t('modals.trade.noMyTiles')}</div>
                    ) : (
                      myTradeableTiles.map((t) => {
                        const checked = offerTileIds.includes(t.id);
                        return (
                          <button
                            key={t.id}
                            type="button"
                            className={`trade-tile-chip ${checked ? 'selected' : ''}`}
                            onClick={() => toggleId(offerTileIds, t.id, setOfferTileIds)}
                          >
                            <span>{t.name}</span>
                            <span style={{ color: '#fde68a' }}>{toFa(t.price || 0)}</span>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* Partner Request */}
                <div className="trade-column">
                  <div className="gold-text" style={{ fontSize: 12, fontWeight: 900, marginBottom: 6 }}>
                    {t('modals.trade.partnerRequestHeader', {
                      name: selectedPartner.name.replace(t('board.common.aiSuffix'), '')
                    })}
                  </div>
                  <label style={{ fontSize: 11, color: '#cbd5e1', display: 'block', marginBottom: 6 }}>
                    {t('modals.trade.goldMaxLabel', { max: toFa(selectedPartner.money) })}
                    <input
                      type="number"
                      min={0}
                      max={selectedPartner.money}
                      step={10}
                      value={requestMoney}
                      onChange={(e) => setRequestMoney(Math.max(0, Number(e.target.value) || 0))}
                      className="tazhib-input"
                    />
                  </label>
                  <div className="trade-tile-list">
                    {partnerTradeableTiles.length === 0 ? (
                      <div className="muted-sm">{t('modals.trade.noPartnerTiles')}</div>
                    ) : (
                      partnerTradeableTiles.map((t) => {
                        const checked = requestTileIds.includes(t.id);
                        return (
                          <button
                            key={t.id}
                            type="button"
                            className={`trade-tile-chip ${checked ? 'selected' : ''}`}
                            onClick={() => toggleId(requestTileIds, t.id, setRequestTileIds)}
                          >
                            <span>{t.name}</span>
                            <span style={{ color: '#fde68a' }}>{toFa(t.price || 0)}</span>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            )}

            <div className="flex-between" style={{ marginTop: 14 }}>
              <span className="muted-sm">{t('modals.trade.footerNote')}</span>
              <button
                type="button"
                disabled={!canSubmitTrade || active.isAI}
                className="cta-luminous"
                style={{
                  padding: '9px 20px',
                  borderRadius: 999,
                  fontSize: 12,
                  opacity: canSubmitTrade && !active.isAI ? 1 : 0.45
                }}
                onClick={() => {
                  if (!selectedPartner) return;
                  onSendIntent({
                    type: 'TRADE',
                    toId: selectedPartner.id,
                    offerMoney,
                    requestMoney,
                    offerTileIds,
                    requestTileIds
                  });
                  onClose();
                }}
              >
                {t('modals.trade.submitButton')}
              </button>
            </div>
          </>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <p style={{ margin: 0, fontSize: 12, color: '#cbd5e1' }}>
              {t('modals.trade.pactDescription')}
            </p>
            {tradePartners.map((partner) => {
              const activePact = state.pacts.find(
                (p) =>
                  p.roundsRemaining > 0 &&
                  ((p.p1 === active.id && p.p2 === partner.id) || (p.p1 === partner.id && p.p2 === active.id))
              );
              return (
                <div
                  key={partner.id}
                  className="flex-between"
                  style={{
                    padding: '10px 12px',
                    borderRadius: 12,
                    background: 'rgba(255,255,255,0.04)',
                    border: activePact
                      ? '1px solid rgba(34,197,94,0.45)'
                      : '1px solid rgba(252,211,77,0.18)'
                  }}
                >
                  <div>
                    <div style={{ fontSize: 12.5, fontWeight: 800, color: '#fff' }}>
                      {partner.name.replace(t('board.common.aiSuffix'), '')}
                    </div>
                    <div style={{ fontSize: 10.5, color: activePact ? '#86efac' : '#94a3b8' }}>
                      {activePact
                        ? t('modals.trade.pactActive', { rounds: toFa(activePact.roundsRemaining) })
                        : t('modals.trade.pactInactive')}
                    </div>
                  </div>
                  {activePact ? (
                    <button
                      type="button"
                      disabled={active.isAI}
                      className="btn-crimson"
                      style={{ padding: '7px 14px', borderRadius: 999, fontSize: 11 }}
                      onClick={() => onSendIntent({ type: 'BREAK_PACT', partnerId: partner.id })}
                    >
                      {t('modals.trade.breakPactButton')}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={active.isAI || state.mode !== 'advanced'}
                      className="cta-luminous"
                      style={{ padding: '7px 14px', borderRadius: 999, fontSize: 11 }}
                      onClick={() => onSendIntent({ type: 'FORM_PACT', partnerId: partner.id })}
                    >
                      {t('modals.trade.formPactButton')}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
