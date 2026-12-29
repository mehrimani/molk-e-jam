import React, { useEffect, useMemo, useState } from 'react';
import type {
  GameState,
  PlayerIntent,
  RajazCatalogResponse,
  RajazKind,
  TurnTimerEvent
} from '@molk/contracts';
import { TILES, TOKENS } from '@molk/game-data';
import { currentPlayer } from '@molk/engine';
import { HERO_ASSET_KEYS } from '@molk/assets';
import { t } from '@molk/i18n';
import { BoardModals } from './modals/BoardModals';
import { RajazMatchPanel, type ActiveRajazToast } from '../../rajaz/ui/RajazMatchPanel';
import { computeTurnCountdown } from '../lib/boardLayout';
import { SpectatorBanner } from './SpectatorBanner';
import { ActiveHeroHudCard } from './ActiveHeroHudCard';
import { PlayersListHudCard } from './PlayersListHudCard';
import { BattleLogPanel } from './BattleLogPanel';
import { BoardTileCell } from './BoardTileCell';
import { BoardCenterSanctuary } from './BoardCenterSanctuary';
import { DeedCardPanel } from './DeedCardPanel';

interface BoardViewProps {
  state: GameState;
  selectedTileId: number;
  assetUrls: Record<string, string>;
  turnTimer?: TurnTimerEvent | null;
  rajazCatalog?: RajazCatalogResponse | null;
  rajazToasts?: ActiveRajazToast[];
  rajazCooldownRemainingMs?: number;
  rajazError?: string | null;
  onSendRajaz?: (kind: RajazKind, itemId: string) => void;
  onOpenRajazBrowser?: () => void;
  isSpectator?: boolean;
  spectatorRoomCode?: string | null;
  onLeaveSpectator?: () => void;
  onSelectTile: (id: number) => void;
  onSendIntent: (intent: PlayerIntent) => void;
  onReclaimControl?: () => void;
  onNewMatch: () => void;
  onOpenManage: () => void;
}

export const BoardView: React.FC<BoardViewProps> = ({
  state,
  selectedTileId,
  assetUrls,
  turnTimer,
  rajazCatalog,
  rajazToasts = [],
  rajazCooldownRemainingMs = 0,
  rajazError,
  onSendRajaz,
  onOpenRajazBrowser,
  isSpectator = false,
  spectatorRoomCode = null,
  onLeaveSpectator,
  onSelectTile,
  onSendIntent,
  onReclaimControl,
  onNewMatch,
  onOpenManage
}) => {
  const [rolling, setRolling] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [localPhaseStartMs, setLocalPhaseStartMs] = useState(() => Date.now());
  const [showTradeModal, setShowTradeModal] = useState(false);
  const [mutedPlayerIds, setMutedPlayerIds] = useState<Record<string, boolean>>({});

  const toggleMutePlayer = (playerId: string) => {
    setMutedPlayerIds((prev) => ({ ...prev, [playerId]: !prev[playerId] }));
  };

  const active = currentPlayer(state);
  const human = state.players.find((p) => !p.isAI || p.botTakeover) || state.players[0];

  useEffect(() => {
    setLocalPhaseStartMs(Date.now());
  }, [active.id, state.phase, state.cycle, state.logCounter]);

  useEffect(() => {
    if (state.phase === 'game_over') return;
    const id = window.setInterval(() => setNowMs(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [state.phase]);

  const countdown = useMemo(
    () => computeTurnCountdown(state.phase, turnTimer, nowMs, localPhaseStartMs),
    [state.phase, turnTimer, nowMs, localPhaseStartMs]
  );

  const humanTok = TOKENS.find((t) => t.id === human.tokenId) || TOKENS[0];
  const humanHeroImg = assetUrls[HERO_ASSET_KEYS[human.tokenId] || 'hero_rostam'];

  const canPeekDecks =
    !active.isAI &&
    state.phase === 'pre_roll' &&
    state.mode === 'advanced' &&
    active.tokenId === 'jam' &&
    active.powerReady;

  const triggerRoll = () => {
    setRolling(true);
    setTimeout(() => {
      onSendIntent({ type: 'START_ROLL' });
      setRolling(false);
    }, 320);
  };

  return (
    <>
      {isSpectator && (
        <SpectatorBanner
          spectatorRoomCode={spectatorRoomCode}
          onLeaveSpectator={onLeaveSpectator}
        />
      )}
      <section className="board-layout">
        {/* RIGHT HUD COLUMN (3fr): ACTIVE HERO + PLAYERS + LIVE BATTLE LOG */}
        <div className="stack-16">
          <ActiveHeroHudCard
            active={active}
            human={human}
            humanHeroImg={humanHeroImg}
            onOpenManage={onOpenManage}
            onOpenTrade={() => setShowTradeModal(true)}
            onNewMatch={onNewMatch}
            onReclaimControl={onReclaimControl}
          />

          <PlayersListHudCard
            players={state.players}
            pacts={state.pacts}
            activeId={active.id}
            humanId={human.id}
            assetUrls={assetUrls}
            mutedPlayerIds={mutedPlayerIds}
            onToggleMute={toggleMutePlayer}
          />

          <BattleLogPanel logs={state.logs} />
        </div>

        {/* CENTER STAGE (6fr): ORNATE PERSIAN TAZHIB 40-TILE (11×11) GAME BOARD */}
        <div>
          <div className="board-outer">
            <svg className="crest-top" width="140" height="22" viewBox="0 0 160 26">
              <path d="M10,16 Q46,14 80,2 Q114,14 150,16" fill="#0b1326" stroke="#f4c85b" strokeWidth="1.8" />
              <polygon
                points="80,3 87,13 80,22 73,13"
                fill="var(--accent-glow)"
                stroke="#fff4cc"
                strokeWidth="1.2"
              />
            </svg>

            <div className="board-grid-11" role="grid" aria-label={t('board.layout.boardAriaLabel')}>
              {TILES.map((tile) => (
                <BoardTileCell
                  key={tile.id}
                  tile={tile}
                  prop={state.properties[tile.id]}
                  players={state.players}
                  activeId={active.id}
                  assetUrls={assetUrls}
                  isSelected={selectedTileId === tile.id}
                  onSelectTile={onSelectTile}
                />
              ))}

              <BoardCenterSanctuary
                state={state}
                active={active}
                humanTok={humanTok}
                assetUrls={assetUrls}
                countdown={countdown}
                rolling={rolling}
                canPeekDecks={canPeekDecks}
                onTriggerRoll={triggerRoll}
                onSendIntent={onSendIntent}
              />
            </div>
          </div>
        </div>

        {/* LEFT HUD COLUMN (3fr): OGIVAL PERSIAN ARCH TERRITORY DEED CARD */}
        <div className="stack-16">
          <DeedCardPanel
            state={state}
            active={active}
            selectedTileId={selectedTileId}
            assetUrls={assetUrls}
            onSendIntent={onSendIntent}
            onOpenManage={onOpenManage}
          />
        </div>
      </section>

      {/* LIVE MULTIPLAYER OVERLAYS & MODALS */}
      <BoardModals
        state={state}
        assetUrls={assetUrls}
        countdown={countdown}
        showTrade={showTradeModal}
        onCloseTrade={() => setShowTradeModal(false)}
        onSendIntent={onSendIntent}
        onOpenManage={onOpenManage}
        onNewMatch={onNewMatch}
      />

      {/* RAJAZ-KHANI & MYTHOLOGICAL EMOJI WHEEL + ANIMATED TOASTS */}
      {onSendRajaz && (
        <RajazMatchPanel
          players={state.players}
          localPlayerId={human.id}
          catalog={rajazCatalog ?? null}
          toasts={rajazToasts}
          mutedPlayerIds={mutedPlayerIds}
          cooldownRemainingMs={rajazCooldownRemainingMs}
          errorMessage={rajazError}
          onToggleMute={toggleMutePlayer}
          onSendRajaz={onSendRajaz}
          onOpenBrowser={onOpenRajazBrowser}
        />
      )}
    </>
  );
};
