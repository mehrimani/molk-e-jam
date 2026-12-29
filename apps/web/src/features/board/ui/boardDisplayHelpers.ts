import type { LogEntry, PlayerState } from '@molk/contracts';
import type { TileDef } from '@molk/game-data';
import { t } from '@molk/i18n';

export function getPlayerPresenceBadge(p: PlayerState): {
  label: string;
  dotColor: string;
  bg: string;
  color: string;
} {
  if (p.botTakeover) {
    return {
      label: t('board.presence.botTakeover'),
      dotColor: '#f59e0b',
      bg: 'rgba(245,158,11,0.18)',
      color: '#fcd34d'
    };
  }
  if (!p.connected && !p.isAI) {
    return {
      label: t('board.presence.disconnected'),
      dotColor: '#ef4444',
      bg: 'rgba(239,68,68,0.18)',
      color: '#fca5a5'
    };
  }
  if (p.isAI) {
    return {
      label: t('board.presence.ai'),
      dotColor: '#94a3b8',
      bg: 'rgba(148,163,184,0.14)',
      color: '#cbd5e1'
    };
  }
  return {
    label: t('board.presence.online'),
    dotColor: '#22c55e',
    bg: 'rgba(34,197,94,0.15)',
    color: '#86efac'
  };
}

export function getLogDotColor(type: LogEntry['type']): string {
  switch (type) {
    case 'good':
      return '#22c55e';
    case 'warn':
      return '#f59e0b';
    case 'danger':
      return '#ef4444';
    case 'epic':
      return '#38bdf8';
    case 'victory':
      return '#facc15';
    default:
      return '#94a3b8';
  }
}

export function tileEmoji(tile: TileDef): string {
  switch (tile.type) {
    case 'go':
      return '☀️';
    case 'jail':
      return '⛓️';
    case 'free':
      return '🛡️';
    case 'go_jail':
      return '🕳️';
    case 'chance':
      return '🕊️';
    case 'chest':
      return '📜';
    case 'tax':
      return '⚖️';
    case 'railroad':
      return '🐎';
    case 'utility':
      return tile.id === 12 ? '💧' : '🔥';
    default:
      return tile.isMazandaran ? '🌲' : '';
  }
}
