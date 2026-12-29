import React from 'react';
import { toFa } from '@molk/theme';
import { t } from '@molk/i18n';
import type { TurnCountdownView } from '../lib/boardLayout';

interface DiceStageProps {
  dice: [number, number];
  isGameOver: boolean;
  rolling: boolean;
  countdown: TurnCountdownView;
}

export const DiceStage: React.FC<DiceStageProps> = ({ dice, isGameOver, rolling, countdown }) => {
  const ringRadius = 18;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - countdown.ratio);
  const timerUrgent = countdown.remainingSeconds <= 8 && !isGameOver;

  return (
    <div className="flex-center" style={{ gap: 12 }}>
      <div className={`die-3d ${rolling ? 'die-rolling' : ''}`}>{toFa(dice[0])}</div>
      <div className={`die-3d ${rolling ? 'die-rolling' : ''}`}>{toFa(dice[1])}</div>

      {!isGameOver && (
        <div
          aria-label={
            countdown.isSubDecision
              ? t('board.center.subDecisionTimerAria')
              : t('board.center.mainTurnTimerAria')
          }
          title={
            countdown.isSubDecision
              ? t('board.center.subDecisionTimerTitle')
              : t('board.center.mainTurnTimerTitle')
          }
          style={{
            position: 'relative',
            width: 46,
            height: 46,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: '50%',
            background: 'rgba(11,19,38,0.82)',
            boxShadow: timerUrgent
              ? '0 0 14px rgba(239,68,68,0.55)'
              : '0 0 12px rgba(244,200,91,0.28)'
          }}
        >
          <svg width="46" height="46" viewBox="0 0 46 46" style={{ transform: 'rotate(-90deg)' }}>
            <circle
              cx="23"
              cy="23"
              r={ringRadius}
              fill="none"
              stroke="rgba(255,255,255,0.14)"
              strokeWidth="3.5"
            />
            <circle
              cx="23"
              cy="23"
              r={ringRadius}
              fill="none"
              stroke={
                timerUrgent ? '#ef4444' : countdown.isSubDecision ? '#f59e0b' : 'var(--accent-glow)'
              }
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeDasharray={ringCircumference}
              strokeDashoffset={ringDashOffset}
              style={{ transition: 'stroke-dashoffset 0.25s linear, stroke 0.2s ease' }}
            />
          </svg>
          <span
            style={{
              position: 'absolute',
              fontSize: 12,
              fontWeight: 900,
              color: timerUrgent ? '#fca5a5' : '#fef3c7'
            }}
          >
            {toFa(countdown.remainingSeconds)}
          </span>
        </div>
      )}
    </div>
  );
};
