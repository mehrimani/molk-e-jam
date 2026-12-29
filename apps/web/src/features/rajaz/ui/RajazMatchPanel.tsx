import React, { useMemo, useState } from 'react';
import type { PlayerState, RajazBroadcastEvent, RajazCatalogResponse, RajazKind } from '@molk/contracts';
import { RAJAZ_EMOJIS, RAJAZ_VERSES } from '@molk/game-data';
import { t } from '@molk/i18n';
import { toFa } from '@molk/theme';
import { filterRajazVerses } from '../api/rajazClient';

export interface ActiveRajazToast {
  toastId: string;
  event: RajazBroadcastEvent;
}

interface RajazMatchPanelProps {
  players: PlayerState[];
  localPlayerId: string;
  catalog: RajazCatalogResponse | null;
  toasts: ActiveRajazToast[];
  mutedPlayerIds: Record<string, boolean>;
  cooldownRemainingMs: number;
  errorMessage?: string | null;
  onToggleMute: (playerId: string) => void;
  onSendRajaz: (kind: RajazKind, itemId: string) => void;
  onOpenBrowser?: () => void;
}

export const RajazMatchPanel: React.FC<RajazMatchPanelProps> = ({
  players,
  localPlayerId,
  catalog,
  toasts,
  mutedPlayerIds,
  cooldownRemainingMs,
  errorMessage,
  onToggleMute,
  onSendRajaz,
  onOpenBrowser
}) => {
  const [wheelOpen, setWheelOpen] = useState(false);
  const [tab, setTab] = useState<'pinned' | 'emojis' | 'verses'>('pinned');
  const [quickQuery, setQuickQuery] = useState('');

  const emojis = catalog?.emojis?.length ? catalog.emojis : RAJAZ_EMOJIS;
  const verses = catalog?.verses?.length ? catalog.verses : RAJAZ_VERSES;
  const pinnedIds = catalog?.pinnedVerseIds ?? [];

  const pinnedVerses = useMemo(() => {
    const map = new Map(verses.map((v) => [v.id, v]));
    const resolved = pinnedIds.map((id) => map.get(id)).filter((v): v is NonNullable<typeof v> => Boolean(v));
    return resolved.length > 0 ? resolved : verses.slice(0, 3);
  }, [verses, pinnedIds]);

  const filteredQuickVerses = useMemo(
    () => filterRajazVerses(verses, quickQuery, 'all').slice(0, 12),
    [verses, quickQuery]
  );

  const visibleToasts = useMemo(
    () => toasts.filter((toast) => !mutedPlayerIds[toast.event.senderPlayerId]),
    [toasts, mutedPlayerIds]
  );

  const opponents = useMemo(
    () => players.filter((p) => p.id !== localPlayerId),
    [players, localPlayerId]
  );

  const isCoolingDown = cooldownRemainingMs > 0;

  const triggerSend = (kind: RajazKind, itemId: string) => {
    if (isCoolingDown) return;
    onSendRajaz(kind, itemId);
    setWheelOpen(false);
  };

  return (
    <>
      {/* Animated Rajaz Toast Bubbles */}
      {visibleToasts.length > 0 && (
        <div className="rajaz-toast-stack" aria-live="polite">
          {visibleToasts.map(({ toastId, event }) => (
            <div
              key={toastId}
              className={`rajaz-toast-bubble ${event.kind === 'emoji' ? 'is-emoji' : 'is-verse'}`}
            >
              <div className="rajaz-toast-sender">
                <span>{event.senderName}</span>
                {event.heroFa && <span className="rajaz-toast-hero">• {event.heroFa}</span>}
              </div>
              {event.kind === 'emoji' ? (
                <div className="rajaz-toast-emoji-row">
                  <span className="rajaz-toast-symbol">{event.symbol || '✨'}</span>
                  <span className="rajaz-toast-title">{event.displayText}</span>
                </div>
              ) : (
                <div className="rajaz-toast-verse-text">«{event.displayText}»</div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Floating Quick Rajaz Wheel Control */}
      <div className="rajaz-wheel-anchor">
        {wheelOpen && (
          <div className="tazhib-card rajaz-wheel-popover">
            <div className="flex-between" style={{ marginBottom: 8 }}>
              <span className="gold-text" style={{ fontSize: 13, fontWeight: 900 }}>
                {t('rajaz.match.title')}
              </span>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                {onOpenBrowser && (
                  <button
                    type="button"
                    onClick={() => {
                      setWheelOpen(false);
                      onOpenBrowser();
                    }}
                    className="btn-ghost-gold"
                    style={{ padding: '3px 9px', borderRadius: 999, fontSize: 10.5 }}
                  >
                    {t('rajaz.match.editPins')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setWheelOpen(false)}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: '#cbd5e1',
                    cursor: 'pointer',
                    fontSize: 14
                  }}
                  aria-label={t('rajaz.match.closeAria')}
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Tabs */}
            <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
              {(
                [
                  ['pinned', t('rajaz.match.tabPinned', { count: toFa(pinnedVerses.length) })],
                  ['emojis', t('rajaz.match.tabEmojis')],
                  ['verses', t('rajaz.match.tabVerses')]
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTab(key)}
                  className={tab === key ? 'cta-luminous' : 'btn-ghost-gold'}
                  style={{ flex: 1, padding: '6px 8px', borderRadius: 10, fontSize: 11 }}
                >
                  {label}
                </button>
              ))}
            </div>

            {isCoolingDown && (
              <div
                style={{
                  fontSize: 11,
                  color: '#fcd34d',
                  textAlign: 'center',
                  marginBottom: 6,
                  padding: '4px 8px',
                  borderRadius: 8,
                  background: 'rgba(252,211,77,0.12)'
                }}
              >
                {t('rajaz.match.cooldown', { seconds: toFa(Math.ceil(cooldownRemainingMs / 1000)) })}
              </div>
            )}

            {errorMessage && (
              <div
                style={{
                  fontSize: 11,
                  color: '#fca5a5',
                  textAlign: 'center',
                  marginBottom: 6,
                  padding: '4px 8px',
                  borderRadius: 8,
                  background: 'rgba(239,68,68,0.14)'
                }}
              >
                {errorMessage}
              </div>
            )}

            {/* Tab Content */}
            {tab === 'pinned' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {pinnedVerses.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    disabled={isCoolingDown}
                    onClick={() => triggerSend('verse', v.id)}
                    className="rajaz-verse-btn"
                  >
                    <div className="rajaz-verse-btn-text">{v.fullText}</div>
                    <div className="rajaz-verse-btn-meta">
                      <span>{v.heroFa}</span>
                      <span>{v.situationFa}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}

            {tab === 'emojis' && (
              <div className="rajaz-emoji-grid">
                {emojis.map((em) => (
                  <button
                    key={em.id}
                    type="button"
                    disabled={isCoolingDown}
                    onClick={() => triggerSend('emoji', em.id)}
                    className="rajaz-emoji-tile"
                    title={`${em.nameFa} — ${em.motifFa}`}
                  >
                    <span style={{ fontSize: 22, lineHeight: 1 }}>{em.symbol}</span>
                    <span style={{ fontSize: 10, fontWeight: 700, color: '#fef3c7' }}>{em.nameFa}</span>
                  </button>
                ))}
              </div>
            )}

            {tab === 'verses' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <input
                  type="search"
                  value={quickQuery}
                  onChange={(e) => setQuickQuery(e.target.value)}
                  placeholder={t('rajaz.match.quickSearchPlaceholder')}
                  style={{
                    width: '100%',
                    padding: '7px 10px',
                    borderRadius: 10,
                    border: '1px solid rgba(252,211,77,0.28)',
                    background: 'rgba(8,14,30,0.85)',
                    color: '#f8fafc',
                    fontSize: 11.5,
                    fontFamily: 'inherit'
                  }}
                />
                <div style={{ maxHeight: 190, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 5 }}>
                  {filteredQuickVerses.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      disabled={isCoolingDown}
                      onClick={() => triggerSend('verse', v.id)}
                      className="rajaz-verse-btn"
                    >
                      <div className="rajaz-verse-btn-text">{v.fullText}</div>
                      <div className="rajaz-verse-btn-meta">
                        <span>{v.heroFa}</span>
                        <span>{v.situationFa}</span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Per-opponent Mute Strip */}
            {opponents.length > 0 && (
              <div
                style={{
                  marginTop: 10,
                  paddingTop: 8,
                  borderTop: '1px solid rgba(255,255,255,0.08)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 5
                }}
              >
                <div style={{ fontSize: 10.5, color: '#94a3b8', fontWeight: 700 }}>
                  {t('rajaz.match.muteLabel')}
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {opponents.map((op) => {
                    const muted = Boolean(mutedPlayerIds[op.id]);
                    return (
                      <button
                        key={op.id}
                        type="button"
                        onClick={() => onToggleMute(op.id)}
                        style={{
                          padding: '3px 9px',
                          borderRadius: 999,
                          fontSize: 10.5,
                          fontWeight: 700,
                          cursor: 'pointer',
                          border: muted ? '1px solid rgba(239,68,68,0.55)' : '1px solid rgba(255,255,255,0.16)',
                          background: muted ? 'rgba(239,68,68,0.18)' : 'rgba(255,255,255,0.05)',
                          color: muted ? '#fca5a5' : '#e2e8f0'
                        }}
                      >
                        {muted ? '🔇' : '🔊'} {op.name.replace(t('rajaz.match.aiSuffix'), '')}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={() => setWheelOpen((v) => !v)}
          className="cta-luminous rajaz-wheel-fab"
          aria-expanded={wheelOpen}
          title={t('rajaz.match.fabTitle')}
        >
          <span>📯</span>
          <span>{t('rajaz.match.fabLabel')}</span>
          {isCoolingDown && (
            <span className="rajaz-cooldown-badge">{toFa(Math.ceil(cooldownRemainingMs / 1000))}</span>
          )}
        </button>
      </div>
    </>
  );
};
