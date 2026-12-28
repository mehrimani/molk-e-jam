import React, { useEffect, useMemo, useState } from 'react';
import type { GameState, PlayerIntent } from '@molk/contracts';
import { COLOR_GROUPS, TILES, TOKENS } from '@molk/game-data';
import { HERO_ASSET_KEYS, TILE_ASSET_KEYS, TOKEN_ASSET_KEYS } from '@molk/assets';
import { currentPlayer } from '@molk/engine';
import { toFa } from '@molk/theme';
import { NavCrestSvg } from './TazhibSvgs';
import type { TurnCountdownView } from './boardLayout';

interface BoardModalsProps {
  state: GameState;
  assetUrls: Record<string, string>;
  countdown: TurnCountdownView;
  showTrade: boolean;
  onCloseTrade: () => void;
  onSendIntent: (intent: PlayerIntent) => void;
  onOpenManage: () => void;
  onNewMatch: () => void;
}

function CountdownBar({ countdown, label }: { countdown: TurnCountdownView; label: string }) {
  const urgent = countdown.remainingSeconds <= 5;
  return (
    <div style={{ marginBottom: 14 }}>
      <div className="flex-between" style={{ fontSize: 11, marginBottom: 5 }}>
        <span style={{ color: '#cbd5e1', fontWeight: 700 }}>{label}</span>
        <span
          style={{
            color: urgent ? '#fca5a5' : '#fde68a',
            fontWeight: 900,
            padding: '2px 8px',
            borderRadius: 999,
            background: urgent ? 'rgba(239,68,68,0.22)' : 'rgba(244,200,91,0.16)',
            border: urgent ? '1px solid rgba(239,68,68,0.45)' : '1px solid rgba(244,200,91,0.35)'
          }}
        >
          ⏱ {toFa(countdown.remainingSeconds)} ثانیه
        </span>
      </div>
      <div className="countdown-bar-track">
        <div
          className={`countdown-bar-fill ${urgent ? 'urgent' : ''}`}
          style={{ width: `${Math.round(countdown.ratio * 100)}%` }}
        />
      </div>
    </div>
  );
}

export const BoardModals: React.FC<BoardModalsProps> = ({
  state,
  assetUrls,
  countdown,
  showTrade,
  onCloseTrade,
  onSendIntent,
  onOpenManage,
  onNewMatch
}) => {
  const active = currentPlayer(state);
  const human = state.players.find((p) => !p.isAI || p.botTakeover) || state.players[0];

  // Trade & Peace Pact local state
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

  // Jam-e-Jam peek reorder state
  const [peekOrder, setPeekOrder] = useState<string[]>([]);

  useEffect(() => {
    if (showTrade && tradePartners.length > 0 && !tradePartners.some((p) => p.id === partnerId)) {
      setPartnerId(tradePartners[0].id);
      setOfferTileIds([]);
      setRequestTileIds([]);
      setOfferMoney(0);
      setRequestMoney(0);
    }
  }, [showTrade, tradePartners, partnerId]);

  useEffect(() => {
    if (state.peekModal) {
      setPeekOrder(state.peekModal.cards.map((c) => c.id));
    } else {
      setPeekOrder([]);
    }
  }, [state.peekModal]);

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
    <>
      {/* 1. LIVE AUCTION MODAL (15s Countdown) */}
      {state.phase === 'auction' && state.auction && (
        <div className="modal-backdrop">
          <div className="tazhib-card modal-panel" style={{ maxWidth: 500 }}>
            <NavCrestSvg width={108} height={18} />
            {(() => {
              const auc = state.auction!;
              const tile = TILES[auc.tileId];
              const group = tile.group ? COLOR_GROUPS[tile.group] : null;
              const bidder = state.players.find((p) => p.id === auc.eligibleIds[auc.turnCursor])!;
              const leader = auc.highestBidderId
                ? state.players.find((p) => p.id === auc.highestBidderId)
                : null;
              const minNext = auc.highestBid === 0 ? 10 : auc.highestBid + 10;
              const tileArt = assetUrls[TILE_ASSET_KEYS[tile.id]];

              return (
                <>
                  <CountdownBar countdown={countdown} label="شمارشگر زندهٔ مزایده (۱۵ ثانیه)" />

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
                        🔨 مزایدهٔ سرزمین • ارزش پایه: {toFa(tile.price || 0)} زرِ کیانی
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
                      <div className="muted-sm">بالاترین پیشنهاد</div>
                      <div className="gold-text" style={{ fontSize: 18, fontWeight: 900 }}>
                        {toFa(auc.highestBid)} زر
                      </div>
                      <div style={{ fontSize: 10.5, color: '#cbd5e1' }}>
                        {leader ? leader.name.replace(' (هوش مصنوعی)', '') : 'هنوز پیشنهادی ثبت نشده'}
                      </div>
                    </div>
                    <div className="deed-stat-box highlight">
                      <div className="muted-sm">نوبت پیشنهاد</div>
                      <div style={{ fontSize: 14, fontWeight: 900, color: '#fff', marginTop: 2 }}>
                        {bidder.name.replace(' (هوش مصنوعی)', '')}
                      </div>
                      <div style={{ fontSize: 11, color: '#fde68a' }}>
                        موجودی: {toFa(bidder.money)} زرِ کیانی
                      </div>
                    </div>
                  </div>

                  {/* Bidder queue status chips */}
                  <div className="flex-center" style={{ flexWrap: 'wrap', gap: 6, marginBottom: 14 }}>
                    {auc.eligibleIds.map((pid, idx) => {
                      const pl = state.players.find((p) => p.id === pid);
                      if (!pl) return null;
                      const passed = auc.passedIds.includes(pid);
                      const isTurn = idx === auc.turnCursor;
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
                          {pl.name.replace(' (هوش مصنوعی)', '').replace(' (شما)', '')}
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
                            پیشنهاد {toFa(amt)} زر
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        className="btn-crimson"
                        style={{ padding: '9px 18px', borderRadius: 999, fontSize: 12 }}
                        onClick={() => onSendIntent({ type: 'PASS_BID', playerId: bidder.id })}
                      >
                        انصراف از مزایده
                      </button>
                    </div>
                  ) : (
                    <div className="muted-sm" style={{ padding: '6px 0' }}>
                      در انتظار تصمیم {bidder.name}...
                    </div>
                  )}
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* 2. HEROIC DUEL OFFER MODAL */}
      {state.phase === 'duel_offer' && state.pendingDuel && !active.isAI && (
        <div className="modal-backdrop">
          <div className="tazhib-card modal-panel" style={{ maxWidth: 480 }}>
            <NavCrestSvg width={104} height={18} />
            <CountdownBar countdown={countdown} label="مهلت اعلام رَزمِ پهلوانی (۱۵ ثانیه)" />
            <h3 className="gold-text">⚔️ اعلام رَزمِ پهلوانی!</h3>
            <p>
              در سرزمین «{TILES[state.pendingDuel.tileId]?.name}» با رقیب هم‌خانه شده‌اید! شرط نبرد:{' '}
              <strong>۵۰ زرِ کیانی</strong> + <strong>۱ پله صعود در هفت‌خوان</strong>.
            </p>
            <div className="flex-center" style={{ flexWrap: 'wrap', gap: 8 }}>
              {state.pendingDuel.opponentIds.map((oppId) => {
                const opp = state.players.find((p) => p.id === oppId)!;
                const tok = TOKENS.find((t) => t.id === opp.tokenId);
                return (
                  <button
                    type="button"
                    key={oppId}
                    className="btn-crimson"
                    style={{ padding: '10px 18px', borderRadius: 999, fontSize: 12 }}
                    onClick={() => onSendIntent({ type: 'OFFER_DUEL_DECISION', accept: true, opponentId: oppId })}
                  >
                    ⚔️ رَزم با {tok?.symbol} {opp.name.replace(' (هوش مصنوعی)', '')}
                  </button>
                );
              })}
              <button
                type="button"
                className="btn-ghost-gold"
                style={{ padding: '10px 16px', borderRadius: 999, fontSize: 12 }}
                onClick={() => onSendIntent({ type: 'OFFER_DUEL_DECISION', accept: false })}
              >
                عبور مسالمت‌آمیز
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. HEROIC DUEL RESOLVE MODAL (with توکنِ فَرّه toggle) */}
      {state.phase === 'duel_resolve' && state.activeDuel && (
        <div className="modal-backdrop">
          <div className="tazhib-card modal-panel" style={{ maxWidth: 520 }}>
            <NavCrestSvg width={108} height={18} />
            <CountdownBar countdown={countdown} label="مهلت تصمیم رَزمِ پهلوانی (۱۵ ثانیه)" />
            {(() => {
              const d = state.activeDuel!;
              const c = state.players.find((p) => p.id === d.challengerId)!;
              const o = state.players.find((p) => p.id === d.opponentId)!;
              const cImg = assetUrls[HERO_ASSET_KEYS[c.tokenId]] || assetUrls[TOKEN_ASSET_KEYS[c.tokenId]];
              const oImg = assetUrls[HERO_ASSET_KEYS[o.tokenId]] || assetUrls[TOKEN_ASSET_KEYS[o.tokenId]];
              const stakeLabel =
                d.stakeType === 'rent_waiver'
                  ? `معافیت از ${toFa(d.rentAmount)} زرِ راهداری`
                  : '۵۰ زرِ کیانی + ۱ پله هفت‌خوان';

              return (
                <>
                  <h3 className="gold-text">⚔️ میدان رَزمِ پهلوانی</h3>
                  <div style={{ fontSize: 11.5, color: 'var(--accent-glow)', fontWeight: 800, marginBottom: 12 }}>
                    شرط نبرد: {stakeLabel}
                  </div>

                  <div className="duel-arena">
                    <div className={`duel-fighter ${d.challengerRoll > d.opponentRoll ? 'leading' : ''}`}>
                      {cImg && <img src={cImg} alt={c.name} className="duel-avatar" />}
                      <div style={{ fontSize: 12, fontWeight: 800, color: '#fff' }}>
                        {c.name.replace(' (هوش مصنوعی)', '')}
                      </div>
                      <div className="die-3d" style={{ margin: '8px auto 6px' }}>
                        {toFa(d.challengerRoll)}
                      </div>
                      <div style={{ fontSize: 10, color: c.farrahRerollReady ? '#86efac' : '#94a3b8' }}>
                        {d.challengerRerolled
                          ? '✨ توکنِ فَرّه مصرف شد'
                          : c.farrahRerollReady
                            ? '✨ توکنِ فَرّه آماده'
                            : 'توکنِ فَرّه خرج شده'}
                      </div>
                      {!c.isAI && c.farrahRerollReady && !d.challengerRerolled && (
                        <button
                          type="button"
                          className="btn-ghost-gold"
                          style={{ marginTop: 8, padding: '6px 12px', borderRadius: 999, fontSize: 11 }}
                          onClick={() => onSendIntent({ type: 'DUEL_FARRAH_REROLL', playerId: c.id })}
                        >
                          ✨ مصرف توکنِ فَرّه (بازپرتاب)
                        </button>
                      )}
                    </div>

                    <div className="gold-text" style={{ fontSize: 22, fontWeight: 900, alignSelf: 'center' }}>
                      ⚔️
                    </div>

                    <div className={`duel-fighter ${d.opponentRoll > d.challengerRoll ? 'leading' : ''}`}>
                      {oImg && <img src={oImg} alt={o.name} className="duel-avatar" />}
                      <div style={{ fontSize: 12, fontWeight: 800, color: '#fff' }}>
                        {o.name.replace(' (هوش مصنوعی)', '')}
                      </div>
                      <div className="die-3d" style={{ margin: '8px auto 6px' }}>
                        {toFa(d.opponentRoll)}
                      </div>
                      <div style={{ fontSize: 10, color: o.farrahRerollReady ? '#86efac' : '#94a3b8' }}>
                        {d.opponentRerolled
                          ? '✨ توکنِ فَرّه مصرف شد'
                          : o.farrahRerollReady
                            ? '✨ توکنِ فَرّه آماده'
                            : 'توکنِ فَرّه خرج شده'}
                      </div>
                      {!o.isAI && o.farrahRerollReady && !d.opponentRerolled && (
                        <button
                          type="button"
                          className="btn-ghost-gold"
                          style={{ marginTop: 8, padding: '6px 12px', borderRadius: 999, fontSize: 11 }}
                          onClick={() => onSendIntent({ type: 'DUEL_FARRAH_REROLL', playerId: o.id })}
                        >
                          ✨ مصرف توکنِ فَرّه (بازپرتاب)
                        </button>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    className="cta-luminous"
                    style={{ marginTop: 14, padding: '10px 26px', borderRadius: 999, fontSize: 12.5 }}
                    onClick={() => onSendIntent({ type: 'FINALIZE_DUEL' })}
                  >
                    ثبت نتیجهٔ رَزمِ پهلوانی
                  </button>
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* 4. CARD DRAWN MODAL (پیکِ سروش / گنج‌نامه) */}
      {state.phase === 'card_drawn' && state.pendingCard && !active.isAI && (
        <div className="modal-backdrop">
          <div className="tazhib-card modal-panel">
            <NavCrestSvg width={100} height={18} />
            <CountdownBar
              countdown={countdown}
              label={state.pendingCard.deckType === 'chance' ? 'پیکِ سروش (۱۵ ثانیه)' : 'گنج‌نامه و داد (۱۵ ثانیه)'}
            />
            {assetUrls[state.pendingCard.deckType === 'chance' ? 'card_back_chance' : 'card_back_chest'] && (
              <img
                src={assetUrls[state.pendingCard.deckType === 'chance' ? 'card_back_chance' : 'card_back_chest']}
                alt="کارت"
                style={{
                  width: 116,
                  height: 170,
                  objectFit: 'cover',
                  borderRadius: 14,
                  border: '2px solid var(--gold)',
                  marginBottom: 12
                }}
              />
            )}
            <h3 className="gold-text">{state.pendingCard.card.title}</h3>
            <p>{state.pendingCard.card.text}</p>
            <div className="flex-center" style={{ flexWrap: 'wrap' }}>
              {state.pendingCard.canSwap && (
                <button
                  type="button"
                  className="btn-ghost-gold"
                  style={{ padding: '10px 16px', borderRadius: 999, fontSize: 12 }}
                  onClick={() => onSendIntent({ type: 'SIMURGH_SWAP_CARD' })}
                >
                  🪶 تعویض با پَرِ سیمرغ
                </button>
              )}
              <button
                type="button"
                className="cta-luminous"
                style={{ padding: '10px 22px', borderRadius: 999, fontSize: 12 }}
                onClick={() => onSendIntent({ type: 'RESOLVE_CARD' })}
              >
                اجرای حکم کارت
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 5. JAM-E-JAM PEEK MODAL */}
      {state.peekModal && !active.isAI && (
        <div className="modal-backdrop">
          <div className="tazhib-card modal-panel" style={{ maxWidth: 500 }}>
            <NavCrestSvg width={100} height={18} />
            <h3 className="gold-text">
              🏆 پیش‌گویی جامِ جَم ({state.peekModal.deckType === 'chance' ? 'پیکِ سروش' : 'گنج‌نامه'})
            </h3>
            <p>ترتیب ۳ کارت بالای دسته را بچینید (کارت اول زودتر کشیده می‌شود):</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14, textAlign: 'right' }}>
              {peekOrder.map((cid, idx) => {
                const card = state.peekModal!.cards.find((c) => c.id === cid);
                if (!card) return null;
                return (
                  <div
                    key={cid}
                    className="flex-between"
                    style={{
                      padding: '10px 12px',
                      borderRadius: 12,
                      background: 'rgba(255,255,255,0.04)',
                      border: '1px solid rgba(252,211,77,0.22)'
                    }}
                  >
                    <div>
                      <div style={{ fontSize: 12, fontWeight: 800, color: '#fde68a' }}>
                        {toFa(idx + 1)}. {card.title}
                      </div>
                      <div style={{ fontSize: 11, color: '#cbd5e1' }}>{card.text}</div>
                    </div>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button
                        type="button"
                        disabled={idx === 0}
                        className="btn-ghost-gold"
                        style={{ padding: '4px 8px', borderRadius: 8, fontSize: 11, opacity: idx === 0 ? 0.35 : 1 }}
                        onClick={() => {
                          const next = [...peekOrder];
                          [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                          setPeekOrder(next);
                        }}
                      >
                        ▲
                      </button>
                      <button
                        type="button"
                        disabled={idx === peekOrder.length - 1}
                        className="btn-ghost-gold"
                        style={{
                          padding: '4px 8px',
                          borderRadius: 8,
                          fontSize: 11,
                          opacity: idx === peekOrder.length - 1 ? 0.35 : 1
                        }}
                        onClick={() => {
                          const next = [...peekOrder];
                          [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                          setPeekOrder(next);
                        }}
                      >
                        ▼
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            <button
              type="button"
              className="cta-luminous"
              style={{ padding: '10px 22px', borderRadius: 999, fontSize: 12 }}
              onClick={() =>
                onSendIntent({
                  type: 'REORDER_PEEKED',
                  deckType: state.peekModal!.deckType,
                  orderedIds: peekOrder
                })
              }
            >
              ثبت ترتیب کارت‌ها
            </button>
          </div>
        </div>
      )}

      {/* 6. TRADE & PEACE PACT MODAL */}
      {showTrade && (
        <div className="modal-backdrop" onClick={onCloseTrade}>
          <div
            className="tazhib-card modal-panel"
            style={{ maxWidth: 620, textAlign: 'right' }}
            onClick={(e) => e.stopPropagation()}
          >
            <NavCrestSvg width={108} height={18} />
            <div className="flex-between" style={{ marginBottom: 12 }}>
              <h3 className="gold-text" style={{ margin: 0 }}>
                ⚖️ دادوستد و درفشِ صلح و پیمان
              </h3>
              <button
                type="button"
                onClick={onCloseTrade}
                className="btn-ghost-gold"
                style={{ padding: '5px 12px', borderRadius: 999, fontSize: 11 }}
              >
                بستن
              </button>
            </div>

            <div className="flex-center" style={{ justifyContent: 'flex-start', marginBottom: 14 }}>
              <button
                type="button"
                className={`nav-tab ${tradeTab === 'trade' ? 'active' : ''}`}
                onClick={() => setTradeTab('trade')}
              >
                ⚖️ پیشنهاد معامله
              </button>
              <button
                type="button"
                className={`nav-tab ${tradeTab === 'pact' ? 'active' : ''}`}
                onClick={() => setTradeTab('pact')}
              >
                🤝 درفشِ صلح و پیمان ({toFa(state.pacts.length)})
              </button>
            </div>

            {tradeTab === 'trade' ? (
              <>
                <div style={{ marginBottom: 12 }}>
                  <label style={{ fontSize: 11, color: '#cbd5e1', display: 'block', marginBottom: 6 }}>
                    طرف معامله:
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
                        {p.name.replace(' (هوش مصنوعی)', '')} ({toFa(p.money)} زر)
                      </button>
                    ))}
                  </div>
                </div>

                {selectedPartner && (
                  <div className="trade-grid">
                    {/* My Offer */}
                    <div className="trade-column">
                      <div className="gold-text" style={{ fontSize: 12, fontWeight: 900, marginBottom: 6 }}>
                        پیشنهاد شما ({active.name.replace(' (شما)', '')})
                      </div>
                      <label style={{ fontSize: 11, color: '#cbd5e1', display: 'block', marginBottom: 6 }}>
                        زرِ کیانی (حداکثر {toFa(active.money)}):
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
                          <div className="muted-sm">سرزمین بی‌بنایی برای مبادله ندارید.</div>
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
                        درخواست از {selectedPartner.name.replace(' (هوش مصنوعی)', '')}
                      </div>
                      <label style={{ fontSize: 11, color: '#cbd5e1', display: 'block', marginBottom: 6 }}>
                        زرِ کیانی (حداکثر {toFa(selectedPartner.money)}):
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
                          <div className="muted-sm">رقیب سرزمین بی‌بنایی ندارد.</div>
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
                  <span className="muted-sm">فقط سرزمین‌های بدون کاروانسرا قابل معامله‌اند.</span>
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
                      onCloseTrade();
                    }}
                  >
                    ⚖️ اجرای معامله
                  </button>
                </div>
              </>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <p style={{ margin: 0, fontSize: 12, color: '#cbd5e1' }}>
                  «درفشِ صلح و پیمان» به مدت ۳ دور پرداخت راهداری میان دو پهلوان را معلق می‌کند. شکستن پیش از موعد
                  جریمهٔ ۱۰۰ زرِ کیانی دارد.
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
                          {partner.name.replace(' (هوش مصنوعی)', '')}
                        </div>
                        <div style={{ fontSize: 10.5, color: activePact ? '#86efac' : '#94a3b8' }}>
                          {activePact
                            ? `🤝 پیمان فعال (${toFa(activePact.roundsRemaining)} دور باقی‌مانده)`
                            : 'بدون پیمان فعال'}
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
                          💔 شکستن پیمان (۱۰۰ زر جریمه)
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={active.isAI || state.mode !== 'advanced'}
                          className="cta-luminous"
                          style={{ padding: '7px 14px', borderRadius: 999, fontSize: 11 }}
                          onClick={() => onSendIntent({ type: 'FORM_PACT', partnerId: partner.id })}
                        >
                          🤝 بستن پیمان ۳ دوره
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 7. DEBT SETTLEMENT MODAL */}
      {state.phase === 'debt' && state.pendingDebt && state.pendingDebt.debtorId === human.id && !human.isAI && (
        <div className="modal-backdrop">
          <div className="tazhib-card modal-panel">
            <h3 className="gold-text">⚠️ بدهی اضطراری</h3>
            <p>
              برای «{state.pendingDebt.reason}» مبلغ <strong>{toFa(state.pendingDebt.amount)} زرِ کیانی</strong> بدهکار
              هستید (موجودی فعلی: {toFa(human.money)} زر).
            </p>
            <div className="flex-center" style={{ flexWrap: 'wrap', gap: 8 }}>
              <button
                type="button"
                className="btn-ghost-gold"
                style={{ padding: '9px 16px', borderRadius: 999, fontSize: 12 }}
                onClick={onOpenManage}
              >
                🏰 رهن یا فروش بنا
              </button>
              <button
                type="button"
                disabled={human.money < state.pendingDebt.amount}
                className="cta-luminous"
                style={{
                  padding: '9px 18px',
                  borderRadius: 999,
                  fontSize: 12,
                  opacity: human.money < state.pendingDebt.amount ? 0.4 : 1
                }}
                onClick={() => onSendIntent({ type: 'SETTLE_DEBT' })}
              >
                ✅ تسویه بدهی
              </button>
              <button
                type="button"
                className="btn-crimson"
                style={{ padding: '9px 16px', borderRadius: 999, fontSize: 12 }}
                onClick={() => onSendIntent({ type: 'DECLARE_BANKRUPTCY' })}
              >
                💀 اعلام ورشکستگی
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 8. GAME OVER / VICTORY MODAL */}
      {state.phase === 'game_over' && state.winner && (
        <div className="modal-backdrop">
          <div className="tazhib-card modal-panel" style={{ maxWidth: 520 }}>
            <NavCrestSvg width={116} height={20} />
            <h3 className="gold-text">👑 پایان نبردِ فَرّه و گنج</h3>
            <p>{state.winner.reason}</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 16, textAlign: 'right' }}>
              {state.winner.standings.map((s, idx) => (
                <div
                  key={s.playerId}
                  className="flex-between"
                  style={{
                    padding: '8px 12px',
                    borderRadius: 12,
                    background: idx === 0 ? 'var(--accent-glow-faint)' : 'rgba(255,255,255,0.04)',
                    border: idx === 0 ? '1px solid var(--gold)' : '1px solid rgba(255,255,255,0.08)'
                  }}
                >
                  <span style={{ fontSize: 12.5, fontWeight: 800 }}>
                    {toFa(idx + 1)}. {s.name.replace(' (هوش مصنوعی)', '')}
                  </span>
                  <span style={{ fontSize: 11.5, color: '#fde68a', fontWeight: 800 }}>
                    🌟 {toFa(s.farrahBadges)} • {toFa(s.netWorth)} زر
                  </span>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={onNewMatch}
              className="cta-luminous"
              style={{ padding: '10px 24px', borderRadius: 999, fontSize: 12.5 }}
            >
              شروع دست جدید
            </button>
          </div>
        </div>
      )}
    </>
  );
};
