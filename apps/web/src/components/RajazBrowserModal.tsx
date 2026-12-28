import React, { useEffect, useMemo, useState } from 'react';
import type { RajazCatalogResponse } from '@molk/contracts';
import {
  RAJAZ_EMOJIS,
  RAJAZ_SITUATION_LABELS,
  RAJAZ_VERSES,
  type RajazSituation
} from '@molk/game-data';
import { toFa } from '@molk/theme';
import { filterRajazVerses } from '../services/rajazClient';

interface RajazBrowserModalProps {
  visible: boolean;
  catalog: RajazCatalogResponse | null;
  onClose: () => void;
  onSavePins: (verseIds: string[]) => Promise<void>;
}

const SITUATION_TABS: Array<{ key: RajazSituation | 'all'; label: string }> = [
  { key: 'all', label: 'همهٔ موقعیت‌ها' },
  { key: 'duel', label: RAJAZ_SITUATION_LABELS.duel },
  { key: 'victory', label: RAJAZ_SITUATION_LABELS.victory },
  { key: 'fortress', label: RAJAZ_SITUATION_LABELS.fortress },
  { key: 'escape', label: RAJAZ_SITUATION_LABELS.escape },
  { key: 'greeting', label: RAJAZ_SITUATION_LABELS.greeting },
  { key: 'taunt', label: RAJAZ_SITUATION_LABELS.taunt }
];

export const RajazBrowserModal: React.FC<RajazBrowserModalProps> = ({
  visible,
  catalog,
  onClose,
  onSavePins
}) => {
  const [activeTab, setActiveTab] = useState<'verses' | 'emojis'>('verses');
  const [query, setQuery] = useState('');
  const [situation, setSituation] = useState<RajazSituation | 'all'>('all');
  const [selectedPins, setSelectedPins] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const verses = catalog?.verses?.length ? catalog.verses : RAJAZ_VERSES;
  const emojis = catalog?.emojis?.length ? catalog.emojis : RAJAZ_EMOJIS;
  const maxPins = catalog?.maxPins ?? 3;

  useEffect(() => {
    if (visible) {
      setSelectedPins(catalog?.pinnedVerseIds ?? []);
      setError(null);
      setSavedNotice(null);
    }
  }, [visible, catalog]);

  const filteredVerses = useMemo(
    () => filterRajazVerses(verses, query, situation),
    [verses, query, situation]
  );

  if (!visible) return null;

  const togglePin = (verseId: string) => {
    setError(null);
    setSavedNotice(null);
    setSelectedPins((prev) => {
      if (prev.includes(verseId)) {
        return prev.filter((id) => id !== verseId);
      }
      if (prev.length >= maxPins) {
        setError(`حداکثر ${toFa(maxPins)} بیت رجزخوانی قابل سنجاق کردن است؛ ابتدا یکی را آزاد کنید.`);
        return prev;
      }
      return [...prev, verseId];
    });
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    setSavedNotice(null);
    try {
      await onSavePins(selectedPins);
      setSavedNotice('ابیات برگزیدهٔ رجزخوانی با موفقیت روی پروفایل سنجاق شد.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ذخیرهٔ ابیات سنجاق‌شده');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="tazhib-card modal-panel"
        style={{
          maxWidth: 780,
          width: '94vw',
          maxHeight: '88vh',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          textAlign: 'right'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex-between" style={{ gap: 12, flexWrap: 'wrap' }}>
          <div>
            <h3 className="gold-text" style={{ margin: 0, fontSize: 18 }}>
              📜 دیوانِ رجزخوانی و ایموجی‌های اساطیری
            </h3>
            <p className="muted-sm" style={{ margin: '4px 0 0' }}>
              جستجوی فارسی در ابیات شاهنامهٔ فردوسی • سنجاق حداکثر {toFa(maxPins)} بیت برگزیده برای دسترسی سریع در میدان نبرد
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-ghost-gold"
            style={{ padding: '6px 14px', borderRadius: 999, fontSize: 12 }}
          >
            بستن ✕
          </button>
        </div>

        {/* Mode Switcher */}
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            className={activeTab === 'verses' ? 'cta-luminous' : 'btn-ghost-gold'}
            style={{ padding: '7px 14px', borderRadius: 999, fontSize: 12 }}
            onClick={() => setActiveTab('verses')}
          >
            ابیات شاهنامه ({toFa(verses.length)})
          </button>
          <button
            type="button"
            className={activeTab === 'emojis' ? 'cta-luminous' : 'btn-ghost-gold'}
            style={{ padding: '7px 14px', borderRadius: 999, fontSize: 12 }}
            onClick={() => setActiveTab('emojis')}
          >
            پک ایموجی اساطیری ({toFa(emojis.length)})
          </button>
          <span
            style={{
              marginRight: 'auto',
              fontSize: 12,
              fontWeight: 800,
              color: '#fcd34d',
              background: 'rgba(252,211,77,0.12)',
              border: '1px solid rgba(252,211,77,0.3)',
              padding: '5px 12px',
              borderRadius: 999
            }}
          >
            📌 سنجاق‌شده: {toFa(selectedPins.length)} از {toFa(maxPins)}
          </span>
        </div>

        {activeTab === 'verses' ? (
          <>
            {/* Search & Situation Filters */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="جستجوی فارسی در ابیات، نام پهلوان یا کلیدواژه (مثلاً: رستم، دژ، چاه، پیروزی)..."
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  borderRadius: 12,
                  border: '1px solid rgba(252,211,77,0.32)',
                  background: 'rgba(8,14,30,0.8)',
                  color: '#f8fafc',
                  fontSize: 13,
                  fontFamily: 'inherit',
                  outline: 'none'
                }}
              />

              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {SITUATION_TABS.map((tab) => {
                  const isActive = situation === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setSituation(tab.key)}
                      style={{
                        padding: '5px 11px',
                        borderRadius: 999,
                        fontSize: 11,
                        fontWeight: 700,
                        cursor: 'pointer',
                        border: isActive ? '1px solid #fcd34d' : '1px solid rgba(255,255,255,0.14)',
                        background: isActive ? 'rgba(252,211,77,0.18)' : 'rgba(255,255,255,0.04)',
                        color: isActive ? '#fde68a' : '#cbd5e1'
                      }}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Verse List */}
            <div
              style={{
                flex: 1,
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
                paddingLeft: 4
              }}
            >
              {filteredVerses.length === 0 ? (
                <div className="muted-sm" style={{ textAlign: 'center', padding: 24 }}>
                  هیچ بیتی با این جستجو یافت نشد.
                </div>
              ) : (
                filteredVerses.map((v) => {
                  const pinIndex = selectedPins.indexOf(v.id);
                  const isPinned = pinIndex >= 0;
                  return (
                    <div
                      key={v.id}
                      style={{
                        padding: '10px 14px',
                        borderRadius: 12,
                        background: isPinned ? 'rgba(252,211,77,0.1)' : 'rgba(255,255,255,0.03)',
                        border: isPinned
                          ? '1px solid rgba(252,211,77,0.55)'
                          : '1px solid rgba(255,255,255,0.08)',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 12
                      }}
                    >
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13.5, fontWeight: 800, color: '#fef3c7', lineHeight: 1.7 }}>
                          {v.firstHemistich}
                          <span style={{ color: '#f59e0b', margin: '0 8px' }}>✦</span>
                          {v.secondHemistich}
                        </div>
                        <div style={{ display: 'flex', gap: 10, marginTop: 4, fontSize: 11, color: '#94a3b8' }}>
                          <span>🛡️ {v.heroFa}</span>
                          <span>•</span>
                          <span style={{ color: '#7dd3fc' }}>{v.situationFa}</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => togglePin(v.id)}
                        className={isPinned ? 'cta-luminous' : 'btn-ghost-gold'}
                        style={{
                          padding: '6px 12px',
                          borderRadius: 999,
                          fontSize: 11,
                          flexShrink: 0
                        }}
                      >
                        {isPinned ? `📌 سنجاق #${toFa(pinIndex + 1)}` : 'سنجاق'}
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            {error && (
              <div style={{ fontSize: 12, color: '#fca5a5', background: 'rgba(239,68,68,0.14)', padding: '8px 12px', borderRadius: 10 }}>
                {error}
              </div>
            )}
            {savedNotice && (
              <div style={{ fontSize: 12, color: '#86efac', background: 'rgba(34,197,94,0.14)', padding: '8px 12px', borderRadius: 10 }}>
                {savedNotice}
              </div>
            )}

            <div className="flex-between" style={{ paddingTop: 6, borderTop: '1px solid rgba(255,255,255,0.08)' }}>
              <span className="muted-sm">بدون چت متنی آزاد • تمام ابیات از کاتالوگ رسمی شاهنامه ارسال می‌شوند</span>
              <button
                type="button"
                disabled={saving}
                onClick={handleSave}
                className="cta-luminous"
                style={{ padding: '9px 20px', borderRadius: 999, fontSize: 12 }}
              >
                {saving ? 'در حال ذخیره...' : 'ذخیرهٔ ابیات سنجاق‌شده'}
              </button>
            </div>
          </>
        ) : (
          <div
            style={{
              flex: 1,
              overflowY: 'auto',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(165px, 1fr))',
              gap: 10,
              paddingLeft: 4
            }}
          >
            {emojis.map((em) => (
              <div
                key={em.id}
                style={{
                  padding: 12,
                  borderRadius: 14,
                  background: 'rgba(255,255,255,0.04)',
                  border: `1px solid ${em.accentColor}55`,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  textAlign: 'center',
                  gap: 6
                }}
              >
                <span style={{ fontSize: 30, lineHeight: 1 }}>{em.symbol}</span>
                <div style={{ fontSize: 12.5, fontWeight: 800, color: '#fef3c7' }}>{em.nameFa}</div>
                <div style={{ fontSize: 10.5, color: '#94a3b8', lineHeight: 1.5 }}>{em.motifFa}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
