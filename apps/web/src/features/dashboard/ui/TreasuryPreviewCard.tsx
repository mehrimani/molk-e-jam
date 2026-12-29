import React from 'react';
import type { TreasuryOverviewDto, TreasurySummaryDto } from '@molk/contracts';
import { t } from '@molk/i18n';
import { toFa } from '@molk/theme';

interface TreasuryPreviewCardProps {
  treasury?: TreasuryOverviewDto | null;
  treasurySummary?: TreasurySummaryDto | null;
  assetUrls: Record<string, string>;
  onOpenTreasury?: () => void;
}

export const TreasuryPreviewCard: React.FC<TreasuryPreviewCardProps> = ({
  treasury,
  treasurySummary,
  assetUrls,
  onOpenTreasury
}) => {
  const relics =
    treasury && treasury.loadout.pinnedRelicIds.length > 0
      ? treasury.loadout.pinnedRelicIds
          .map((id) => treasury.items.find((i) => i.id === id))
          .filter((i): i is NonNullable<typeof i> => Boolean(i))
          .map((i) => [i.previewKey, i.nameFa] as const)
      : treasurySummary && treasurySummary.pinnedRelics.length > 0
        ? treasurySummary.pinnedRelics.map((i) => [i.previewKey, i.nameFa] as const)
        : [
            ['token_rakhsh', t('dashboard.treasuryPreview.fallbackRelics.rakhsh')],
            ['token_simurgh', t('dashboard.treasuryPreview.fallbackRelics.simurgh')],
            ['token_jam', t('dashboard.treasuryPreview.fallbackRelics.jam')],
            ['token_gorz', t('dashboard.treasuryPreview.fallbackRelics.gorz')],
            ['token_arash', t('dashboard.treasuryPreview.fallbackRelics.arash')],
            ['token_derafsh', t('dashboard.treasuryPreview.fallbackRelics.derafsh')]
          ] as const;

  return (
    <div
      className="tazhib-card"
      onClick={() => onOpenTreasury?.()}
      style={{ padding: 16, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', cursor: 'pointer' }}
    >
      <div className="flex-between" style={{ marginBottom: 12 }}>
        <span className="gold-text" style={{ fontSize: 12, fontWeight: 900 }}>{t('dashboard.treasuryPreview.title')}</span>
        <span style={{ fontSize: 10, color: '#94a3b8' }}>
          {toFa(treasury?.ownedCount ?? treasurySummary?.ownedCount ?? 4)}/{toFa(treasury?.totalCount ?? treasurySummary?.totalCount ?? 80)}
        </span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 12, placeItems: 'center' }}>
        {relics.map(([k, title], idx) => (
          <div key={`${k}-${idx}`} className="relic-slot" style={{ width: 54, height: 54, cursor: 'pointer' }} title={title}>
            {assetUrls[k] && <img src={assetUrls[k]} alt={title} />}
          </div>
        ))}
      </div>
    </div>
  );
};
