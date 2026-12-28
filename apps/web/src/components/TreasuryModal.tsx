import React, { useMemo, useState } from 'react';
import type { TreasuryCategory, TreasuryItemDto, TreasuryOverviewDto, UpdateLoadoutRequest } from '@molk/contracts';
import { toFa } from '@molk/theme';

interface TreasuryModalProps {
  visible: boolean;
  data: TreasuryOverviewDto | null;
  assetUrls: Record<string, string>;
  onClose: () => void;
  onUpdateLoadout: (req: UpdateLoadoutRequest) => Promise<void>;
}

const CATEGORY_TABS: Array<{ id: 'all' | TreasuryCategory; labelFa: string }> = [
  { id: 'all', labelFa: 'همه (۸۰)' },
  { id: 'board_theme', labelFa: 'تم تالار' },
  { id: 'dice_skin', labelFa: 'تاس سه‌بعدی' },
  { id: 'avatar_frame', labelFa: 'قاب تذهیب' },
  { id: 'hero_skin', labelFa: 'پوسته پهلوان' },
  { id: 'relic_crest', labelFa: 'یادگارها' },
  { id: 'rajaz_pack', labelFa: 'رجزخوانی' }
];

const RARITY_META: Record<string, { labelFa: string; color: string; bg: string }> = {
  common: { labelFa: 'رایج', color: '#cbd5e1', bg: 'rgba(148,163,184,0.16)' },
  rare: { labelFa: 'کمیاب', color: '#38bdf8', bg: 'rgba(56,189,248,0.16)' },
  epic: { labelFa: 'حماسی', color: '#c084fc', bg: 'rgba(192,132,252,0.18)' },
  legendary: { labelFa: 'کیانی', color: '#facc15', bg: 'rgba(250,204,21,0.18)' }
};

export const TreasuryModal: React.FC<TreasuryModalProps> = ({
  visible,
  data,
  assetUrls,
  onClose,
  onUpdateLoadout
}) => {
  const [category, setCategory] = useState<'all' | TreasuryCategory>('all');
  const [ownedOnly, setOwnedOnly] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const filteredItems = useMemo(() => {
    if (!data) return [];
    return data.items.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (ownedOnly && !item.owned) return false;
      return true;
    });
  }, [data, category, ownedOnly]);

  if (!visible) return null;

  const handleEquip = async (item: TreasuryItemDto) => {
    if (!data || !item.owned || busyId) return;
    setBusyId(item.id);
    setError(null);
    try {
      if (item.category === 'board_theme') {
        await onUpdateLoadout({ equippedThemeId: item.id });
      } else if (item.category === 'dice_skin') {
        await onUpdateLoadout({ equippedDiceId: item.id });
      } else if (item.category === 'avatar_frame') {
        await onUpdateLoadout({ equippedFrameId: item.id });
      } else if (item.category === 'relic_crest') {
        const current = data.loadout.pinnedRelicIds ?? [];
        const next = current.includes(item.id)
          ? current.filter((id) => id !== item.id)
          : [...current, item.id].slice(0, 6);
        await onUpdateLoadout({ pinnedRelicIds: next });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در تجهیز قلم تزئینی');
    } finally {
      setBusyId(null);
    }
  };

  const equippedThemeItem = data?.items.find((i) => i.id === data.loadout.equippedThemeId);
  const equippedDiceItem = data?.items.find((i) => i.id === data.loadout.equippedDiceId);
  const equippedFrameItem = data?.items.find((i) => i.id === data.loadout.equippedFrameId);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="tazhib-card modal-panel"
        style={{ maxWidth: 880, width: '95vw', maxHeight: '88vh', display: 'flex', flexDirection: 'column', gap: 14 }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex-between" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div>
            <h3 className="gold-text" style={{ margin: 0, fontSize: 20, fontWeight: 900 }}>
              ✨ گنجینهٔ پهلوان
            </h3>
            <div style={{ fontSize: 11.5, color: '#94a3b8', marginTop: 3 }}>
              تم تالار شخصی است؛ تاس، قاب تذهیب و نشان مهره برای همهٔ حریفان نمایش داده می‌شود • صفر Pay-to-Win
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span
              style={{
                padding: '6px 14px',
                borderRadius: 999,
                fontSize: 12,
                fontWeight: 900,
                background: 'var(--accent-glow-faint)',
                border: '1px solid var(--accent-glow-soft)',
                color: 'var(--accent-glow)'
              }}
            >
              کلکسیون: {toFa(data?.ownedCount ?? 0)} / {toFa(data?.totalCount ?? 80)}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="btn-ghost-gold"
              style={{ padding: '6px 14px', borderRadius: 999, fontSize: 12 }}
            >
              بستن
            </button>
          </div>
        </div>

        {/* Active Loadout Summary */}
        {data && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
              gap: 8,
              padding: 10,
              borderRadius: 14,
              background: 'rgba(255,255,255,0.03)',
              border: '1px solid rgba(244,200,91,0.18)'
            }}
          >
            <div style={{ fontSize: 11.5 }}>
              <div style={{ color: '#94a3b8', fontSize: 10 }}>تم تالار (شخصی)</div>
              <div style={{ fontWeight: 800, color: '#fde68a', marginTop: 2 }}>{equippedThemeItem?.nameFa ?? 'تالار لاجورد'}</div>
            </div>
            <div style={{ fontSize: 11.5 }}>
              <div style={{ color: '#94a3b8', fontSize: 10 }}>تاس سه‌بعدی (نمایان برای حریفان)</div>
              <div style={{ fontWeight: 800, color: '#38bdf8', marginTop: 2 }}>{equippedDiceItem?.nameFa ?? 'تاس عاج کیانی'}</div>
            </div>
            <div style={{ fontSize: 11.5 }}>
              <div style={{ color: '#94a3b8', fontSize: 10 }}>قاب تذهیب (نمایان برای حریفان)</div>
              <div style={{ fontWeight: 800, color: '#f4c85b', marginTop: 2 }}>{equippedFrameItem?.nameFa ?? 'قاب زرین پایه'}</div>
            </div>
            <div style={{ fontSize: 11.5 }}>
              <div style={{ color: '#94a3b8', fontSize: 10 }}>یادگارهای سنجاق‌شده</div>
              <div style={{ fontWeight: 800, color: '#86efac', marginTop: 2 }}>
                {toFa(data.loadout.pinnedRelicIds.length)} از ۶
              </div>
            </div>
          </div>
        )}

        {/* Category Filters */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {CATEGORY_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategory(tab.id)}
                className={category === tab.id ? 'cta-luminous' : 'btn-ghost-gold'}
                style={{ padding: '5px 12px', borderRadius: 999, fontSize: 11, fontWeight: 800 }}
              >
                {tab.labelFa}
              </button>
            ))}
          </div>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: '#cbd5e1', cursor: 'pointer' }}>
            <input type="checkbox" checked={ownedOnly} onChange={(e) => setOwnedOnly(e.target.checked)} />
            فقط اقلام آزادشده
          </label>
        </div>

        {error && (
          <div style={{ padding: '8px 12px', borderRadius: 10, background: 'rgba(239,68,68,0.16)', color: '#fca5a5', fontSize: 11.5 }}>
            {error}
          </div>
        )}

        {/* Items Grid */}
        <div
          style={{
            overflowY: 'auto',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
            gap: 10,
            paddingLeft: 4
          }}
        >
          {filteredItems.map((item) => {
            const rarity = RARITY_META[item.rarity] ?? RARITY_META.common;
            const artUrl = assetUrls[item.previewKey];
            const isEquippableSlot =
              item.category === 'board_theme' ||
              item.category === 'dice_skin' ||
              item.category === 'avatar_frame' ||
              item.category === 'relic_crest';
            const isActive = item.equipped || item.pinned;

            return (
              <div
                key={item.id}
                style={{
                  padding: 12,
                  borderRadius: 14,
                  background: isActive ? 'var(--accent-glow-faint)' : 'rgba(255,255,255,0.03)',
                  border: isActive
                    ? `1.5px solid ${item.badgeColor}`
                    : item.owned
                      ? '1px solid rgba(244,200,91,0.24)'
                      : '1px solid rgba(255,255,255,0.08)',
                  opacity: item.owned ? 1 : 0.62,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: 8
                }}
              >
                <div>
                  <div className="flex-between" style={{ gap: 6, marginBottom: 8 }}>
                    <span
                      style={{
                        fontSize: 9.5,
                        fontWeight: 800,
                        padding: '2px 7px',
                        borderRadius: 999,
                        background: rarity.bg,
                        color: rarity.color
                      }}
                    >
                      {rarity.labelFa} • {item.categoryFa}
                    </span>
                    <span
                      style={{
                        width: 10,
                        height: 10,
                        borderRadius: '50%',
                        background: item.badgeColor,
                        boxShadow: `0 0 8px ${item.badgeColor}`
                      }}
                    />
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div
                      className="relic-slot"
                      style={{
                        width: 44,
                        height: 44,
                        flexShrink: 0,
                        borderColor: item.badgeColor
                      }}
                    >
                      {artUrl && <img src={artUrl} alt={item.nameFa} />}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 12, fontWeight: 800, color: '#fff' }}>{item.nameFa}</div>
                      <div style={{ fontSize: 10, color: '#94a3b8', marginTop: 2, lineHeight: 1.4 }}>{item.descriptionFa}</div>
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 4 }}>
                  {!item.owned ? (
                    <span
                      style={{
                        fontSize: 10.5,
                        fontWeight: 700,
                        padding: '4px 10px',
                        borderRadius: 999,
                        background: 'rgba(148,163,184,0.12)',
                        color: '#94a3b8'
                      }}
                    >
                      🔒 قفل
                    </span>
                  ) : isEquippableSlot ? (
                    <button
                      type="button"
                      disabled={busyId === item.id || (item.equipped && item.category !== 'relic_crest')}
                      onClick={() => handleEquip(item)}
                      className={isActive ? 'btn-ghost-gold' : 'cta-luminous'}
                      style={{
                        padding: '5px 12px',
                        borderRadius: 999,
                        fontSize: 10.5,
                        fontWeight: 800,
                        opacity: busyId === item.id ? 0.6 : 1
                      }}
                    >
                      {item.category === 'relic_crest'
                        ? item.pinned
                          ? 'سنجاق‌شده ✓'
                          : 'سنجاق در گنجینه'
                        : item.equipped
                          ? 'تجهیزشده ✓'
                          : 'تجهیز'}
                    </button>
                  ) : (
                    <span
                      style={{
                        fontSize: 10.5,
                        fontWeight: 800,
                        padding: '4px 10px',
                        borderRadius: 999,
                        background: 'rgba(34,197,94,0.15)',
                        color: '#86efac'
                      }}
                    >
                      آزادشده ✓
                    </span>
                  )}
                </div>
              </div>
            );
          })}
          {!data && (
            <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: 24, color: '#94a3b8', fontSize: 12 }}>
              در حال بارگذاری گنجینهٔ ۸۰ قلمی...
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
