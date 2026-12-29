import React from 'react';
import type { WeeklyFarrahAnalyticsDto } from '@molk/contracts';
import { t } from '@molk/i18n';
import { toFa } from '@molk/theme';
import { formatFaBalance } from '../../../shared/lib/persianFormat';
import { WeeklyFarrahChartSvg } from '../../../shared/ui/TazhibSvgs';

interface WeeklyFarrahChartCardProps {
  weeklyFarrah?: WeeklyFarrahAnalyticsDto | null;
}

export const WeeklyFarrahChartCard: React.FC<WeeklyFarrahChartCardProps> = ({
  weeklyFarrah
}) => {
  const growth = weeklyFarrah?.growthPercent ?? 0;
  const positive = growth >= 0;
  const sign = growth > 0 ? '+' : growth < 0 ? '-' : '';
  const arrow = growth > 0 ? ' ↑' : growth < 0 ? ' ↓' : '';

  return (
    <div
      className="tazhib-card"
      data-testid="weekly-farrah-card"
      style={{ padding: 20, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}
    >
      <div className="flex-between" style={{ alignItems: 'flex-start' }}>
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, color: '#94a3b8' }}>{t('dashboard.weeklyChart.title')}</div>
          <div style={{ fontSize: 24, fontWeight: 900, color: '#fff', marginTop: 2 }}>
            {formatFaBalance(weeklyFarrah?.totalFarrahXp ?? 0)}{' '}
            <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--accent-glow)' }}>{t('dashboard.weeklyChart.unit')}</span>
          </div>
          {weeklyFarrah?.peakDay && (
            <div style={{ fontSize: 10, color: '#cbd5e1', marginTop: 2 }}>
              {t('dashboard.weeklyChart.peakDay', {
                day: weeklyFarrah.peakDay.labelFa,
                farrah: formatFaBalance(weeklyFarrah.peakDay.farrahXp)
              })}
            </div>
          )}
        </div>
        <span
          data-testid="weekly-farrah-growth"
          style={{
            padding: '4px 10px',
            borderRadius: 999,
            fontSize: 11,
            fontWeight: 700,
            background: positive ? 'rgba(16,185,129,0.15)' : 'rgba(244,63,94,0.15)',
            border: positive ? '1px solid rgba(52,211,153,0.35)' : '1px solid rgba(251,113,133,0.35)',
            color: positive ? '#6ee7b7' : '#fda4af'
          }}
        >
          {t('dashboard.weeklyChart.growth', { sign, value: toFa(Math.abs(growth)), arrow })}
        </span>
      </div>
      <WeeklyFarrahChartSvg analytics={weeklyFarrah} />
    </div>
  );
};
