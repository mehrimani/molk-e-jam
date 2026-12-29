import React from 'react';
import type { GameState, PlayerIntent, PlayerState } from '@molk/contracts';
import type { TOKENS } from '@molk/game-data';
import { MAX_CYCLES } from '@molk/engine';
import { toFa } from '@molk/theme';
import { t } from '@molk/i18n';
import type { TurnCountdownView } from '../lib/boardLayout';
import { DeckStackButtons } from './DeckStackButtons';
import { DiceStage } from './DiceStage';
import { TurnActionsBar } from './TurnActionsBar';

export interface BoardCenterSanctuaryProps {
  state: GameState;
  active: PlayerState;
  humanTok: (typeof TOKENS)[number];
  assetUrls: Record<string, string>;
  countdown: TurnCountdownView;
  rolling: boolean;
  canPeekDecks: boolean;
  onTriggerRoll: () => void;
  onSendIntent: (intent: PlayerIntent) => void;
}

export const BoardCenterSanctuary: React.FC<BoardCenterSanctuaryProps> = ({
  state,
  active,
  humanTok,
  assetUrls,
  countdown,
  rolling,
  canPeekDecks,
  onTriggerRoll,
  onSendIntent
}) => (
  <div className="board-center-cell">
    {assetUrls.board_center && (
      <img
        src={assetUrls.board_center}
        alt={t('board.center.artworkAlt')}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
      />
    )}
    <div
      style={{
        position: 'absolute',
        inset: 0,
        background: 'linear-gradient(to top, rgba(0,0,0,0.92), rgba(0,0,0,0.48), rgba(0,0,0,0.58))'
      }}
    />

    <div
      style={{
        position: 'relative',
        zIndex: 2,
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: 12,
        textAlign: 'center',
        gap: 8
      }}
    >
      <div
        className="flex-center"
        style={{
          padding: '4px 14px',
          borderRadius: 999,
          background: 'rgba(0,0,0,0.65)',
          border: '1px solid rgba(252,211,77,0.45)',
          backdropFilter: 'blur(8px)'
        }}
      >
        <span
          style={{
            width: 8,
            height: 8,
            borderRadius: '50%',
            background: 'var(--accent-glow)',
            boxShadow: '0 0 8px var(--accent-glow)'
          }}
        />
        <span className="gold-text" style={{ fontSize: 12, fontWeight: 900 }}>
          {t('board.center.cycleLabel', {
            current: toFa(Math.min(state.cycle, MAX_CYCLES)),
            max: toFa(MAX_CYCLES)
          })}
        </span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 9 }}>
        <DiceStage
          dice={state.lastDice}
          isGameOver={state.phase === 'game_over'}
          rolling={rolling}
          countdown={countdown}
        />

        <div
          style={{
            fontSize: 11.5,
            fontWeight: 700,
            color: '#fef3c7',
            background: 'rgba(0,0,0,0.62)',
            padding: '4px 12px',
            borderRadius: 999,
            border: '1px solid rgba(255,255,255,0.16)'
          }}
        >
          {t('board.center.turnAndSum', {
            name: active.name,
            sum: toFa(state.lastDice[0] + state.lastDice[1] + state.movementShift)
          })}
        </div>

        <TurnActionsBar
          state={state}
          active={active}
          humanTok={humanTok}
          onTriggerRoll={onTriggerRoll}
          onSendIntent={onSendIntent}
        />
      </div>

      <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div className="log-scroll">
          {state.logs.slice(0, 4).map((l) => (
            <div key={l.id}>{l.text}</div>
          ))}
        </div>
        <DeckStackButtons
          chanceCount={state.decks.chance.length}
          chestCount={state.decks.chest.length}
          canPeekDecks={canPeekDecks}
          onSendIntent={onSendIntent}
        />
      </div>
    </div>
  </div>
);
