import React, { useMemo, useState } from 'react';
import type { HeroCatalogEntry, PlayerProfile } from '@molk/contracts';
import { TOKENS, type TokenId } from '@molk/game-data';
import { toFa } from '@molk/theme';
import { t } from '@molk/i18n';
import { selectStarterHeroes } from '../api/authClient';
import { NavCrestSvg } from '../../../shared/ui/TazhibSvgs';

interface StarterHeroOnboardingModalProps {
  visible: boolean;
  heroes: HeroCatalogEntry[];
  assetUrls: Record<string, string>;
  onCompleted: (profile: PlayerProfile) => void;
}

export const StarterHeroOnboardingModal: React.FC<StarterHeroOnboardingModalProps> = ({
  visible,
  heroes,
  assetUrls,
  onCompleted
}) => {
  const catalog: HeroCatalogEntry[] = useMemo(
    () => (heroes.length === 10 ? heroes : (TOKENS as unknown as HeroCatalogEntry[])),
    [heroes]
  );

  const [selectedIds, setSelectedIds] = useState<TokenId[]>([]);
  const [focusedId, setFocusedId] = useState<TokenId>(catalog[0]?.id ?? 'rakhsh');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!visible) return null;

  const focusedHero = catalog.find((h) => h.id === focusedId) ?? catalog[0];

  const toggleSelect = (id: TokenId) => {
    setError(null);
    setFocusedId(id);
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 4) return prev;
      return [...prev, id];
    });
  };

  const handleConfirm = async () => {
    if (selectedIds.length !== 4 || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const updated = await selectStarterHeroes(selectedIds);
      onCompleted(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('auth.errors.selectStartersFallback'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" style={{ zIndex: 1200 }}>
      <div
        className="tazhib-card modal-panel"
        style={{ maxWidth: 860, width: '94vw', maxHeight: '90vh', overflowY: 'auto', textAlign: 'right' }}
      >
        <div className="flex-center" style={{ flexDirection: 'column', marginBottom: 12 }}>
          <NavCrestSvg width={110} height={20} />
          <h3 className="gold-text" style={{ margin: '6px 0 4px', fontSize: 20 }}>
            {t('auth.starterModal.title', { count: toFa(selectedIds.length) })}
          </h3>
          <p className="muted-sm" style={{ margin: 0, textAlign: 'center' }}>
            {t('auth.starterModal.descBeforeStrong')}{' '}
            <strong style={{ color: 'var(--gold)' }}>{t('auth.starterModal.descStrong')}</strong>{' '}
            {t('auth.starterModal.descAfterStrong')}
          </p>
        </div>

        {/* Focused Hero Detail Preview */}
        {focusedHero && (
          <div
            style={{
              display: 'flex',
              gap: 16,
              padding: 14,
              borderRadius: 16,
              marginBottom: 14,
              background: 'rgba(255,255,255,0.04)',
              border: '1px solid rgba(252,211,77,0.28)',
              alignItems: 'center',
              flexWrap: 'wrap'
            }}
          >
            {focusedHero.heroAssetKey && assetUrls[focusedHero.heroAssetKey] && (
              <img
                src={assetUrls[focusedHero.heroAssetKey]}
                alt={focusedHero.heroName || focusedHero.name}
                style={{
                  width: 92,
                  height: 118,
                  objectFit: 'cover',
                  borderRadius: 12,
                  border: `2px solid ${focusedHero.color}`
                }}
              />
            )}
            <div style={{ flex: 1, minWidth: 220 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                <span style={{ fontSize: 20 }}>{focusedHero.symbol}</span>
                <strong className="gold-text" style={{ fontSize: 16 }}>
                  {focusedHero.heroName || focusedHero.name}
                </strong>
                {focusedHero.heroTitle && (
                  <span className="muted-sm" style={{ fontSize: 11 }}>
                    • {focusedHero.heroTitle}
                  </span>
                )}
              </div>
              <div style={{ fontSize: 12, color: 'var(--gold)', fontWeight: 700, marginBottom: 4 }}>
                {t('auth.starterModal.specialPowerPrefix', { powerName: focusedHero.powerName })}{' '}
                <span style={{ color: 'var(--text-main, #f8fafc)', fontWeight: 400 }}>{focusedHero.powerDesc}</span>
              </div>
              <p className="muted-sm" style={{ margin: 0, fontSize: 11, lineHeight: 1.7 }}>
                {focusedHero.heroStory || focusedHero.myth}
              </p>
            </div>
          </div>
        )}

        {/* 10 Heroes Grid */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(148px, 1fr))',
            gap: 10,
            marginBottom: 16
          }}
        >
          {catalog.map((hero) => {
            const isSelected = selectedIds.includes(hero.id);
            const isFocused = focusedHero?.id === hero.id;
            const disabled = !isSelected && selectedIds.length >= 4;
            return (
              <button
                key={hero.id}
                type="button"
                onClick={() => toggleSelect(hero.id)}
                onMouseEnter={() => setFocusedId(hero.id)}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 6,
                  padding: 10,
                  borderRadius: 14,
                  cursor: disabled ? 'not-allowed' : 'pointer',
                  opacity: disabled ? 0.55 : 1,
                  background: isSelected ? 'rgba(252,211,77,0.16)' : 'rgba(255,255,255,0.03)',
                  border: isSelected
                    ? '2px solid var(--gold)'
                    : isFocused
                      ? '1px solid rgba(252,211,77,0.5)'
                      : '1px solid rgba(255,255,255,0.12)',
                  color: 'inherit',
                  transition: 'all 0.15s ease'
                }}
              >
                {hero.heroAssetKey && assetUrls[hero.heroAssetKey] ? (
                  <img
                    src={assetUrls[hero.heroAssetKey]}
                    alt={hero.heroName || hero.name}
                    style={{ width: 64, height: 78, objectFit: 'cover', borderRadius: 10, border: `1px solid ${hero.color}` }}
                  />
                ) : (
                  <span style={{ fontSize: 32 }}>{hero.symbol}</span>
                )}
                <div style={{ fontSize: 12, fontWeight: 800, textAlign: 'center' }}>{hero.heroName || hero.name}</div>
                <div className="muted-sm" style={{ fontSize: 10, textAlign: 'center' }}>
                  {hero.powerName}
                </div>
                <span
                  style={{
                    fontSize: 10,
                    padding: '2px 8px',
                    borderRadius: 999,
                    background: isSelected ? 'var(--gold)' : 'rgba(255,255,255,0.08)',
                    color: isSelected ? '#0b1020' : 'inherit',
                    fontWeight: 700
                  }}
                >
                  {isSelected ? t('auth.starterModal.selectedBadge') : t('auth.starterModal.selectBadge')}
                </span>
              </button>
            );
          })}
        </div>

        {error && (
          <div style={{ color: '#f87171', fontSize: 12, textAlign: 'center', marginBottom: 10, fontWeight: 700 }}>
            {error}
          </div>
        )}

        <div className="flex-center" style={{ gap: 12 }}>
          <button
            type="button"
            disabled={selectedIds.length !== 4 || submitting}
            onClick={handleConfirm}
            className="cta-luminous"
            style={{
              padding: '11px 28px',
              borderRadius: 999,
              fontSize: 13,
              opacity: selectedIds.length === 4 && !submitting ? 1 : 0.45
            }}
          >
            {submitting
              ? t('auth.starterModal.submitting')
              : t('auth.starterModal.confirmButton', { count: toFa(selectedIds.length) })}
          </button>
        </div>
      </div>
    </div>
  );
};
