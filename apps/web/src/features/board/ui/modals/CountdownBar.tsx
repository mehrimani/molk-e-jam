import React from 'react';
import { toFa } from '@molk/theme';
import { t } from '@molk/i18n';
import type { TurnCountdownView } from '../../lib/boardLayout';

export interface CountdownBarProps {
  countdown: TurnCountdownView;
  label: string;
}

export function CountdownBar({ countdown, label }: CountdownBarProps) {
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
          {t('modals.countdown.seconds', { seconds: toFa(countdown.remainingSeconds) })}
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
