import React from 'react';
import type { GameState, LeaderboardEntryDto } from '@molk/contracts';
import { TOKENS } from '@molk/game-data';
import { t } from '@molk/i18n';
import { toFa } from '@molk/theme';

interface LeaderboardCardProps {
  leaderboard?: LeaderboardEntryDto[];
  currentUserId?: string | null;
  players: GameState['players'];
}

export const LeaderboardCard: React.FC<LeaderboardCardProps> = ({
  leaderboard = [],
  currentUserId,
  players
}) => {
  return (
    <div className="tazhib-card" style={{ padding: 16, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
      <div className="flex-between" style={{ marginBottom: 12 }}>
        <span className="gold-text" style={{ fontSize: 12, fontWeight: 900 }}>{t('dashboard.leaderboard.title')}</span>
        <span style={{ fontSize: 10, color: 'var(--accent-glow)' }}>{t('dashboard.leaderboard.liveBadge')}</span>
      </div>
      <div data-testid="pahlavan-leaderboard" style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 12 }}>
        {leaderboard.length > 0
          ? leaderboard.slice(0, 5).map((entry, idx) => {
              const isMe = Boolean(currentUserId && entry.userId === currentUserId);
              return (
                <div
                  key={entry.userId}
                  className="flex-between"
                  style={{
                    padding: '8px 10px',
                    borderRadius: 12,
                    background: isMe ? 'var(--accent-glow-faint)' : 'rgba(255,255,255,0.03)',
                    border: isMe ? '1px solid var(--accent-glow-soft)' : '1px solid rgba(255,255,255,0.06)',
                    boxShadow: isMe ? '0 0 16px -4px var(--accent-glow-soft)' : 'none'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                    <span
                      style={{
                        width: 20,
                        height: 20,
                        flexShrink: 0,
                        borderRadius: '50%',
                        background: isMe
                          ? 'var(--accent-glow)'
                          : idx === 0
                          ? '#fbbf24'
                          : idx === 1
                          ? '#cbd5e1'
                          : '#b45309',
                        color: idx >= 2 && !isMe ? '#fef3c7' : '#020617',
                        fontWeight: 900,
                        fontSize: 10,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center'
                      }}
                    >
                      {toFa(entry.rank)}
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: isMe ? 800 : 700, color: isMe ? '#fff' : '#e2e8f0', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {entry.displayName}
                      </div>
                      <div style={{ fontSize: 9, color: '#94a3b8' }}>{entry.tierNameFa}</div>
                    </div>
                  </div>
                  <span style={{ fontWeight: 800, color: isMe ? 'var(--accent-glow)' : '#fcd34d', flexShrink: 0 }}>
                    {toFa(entry.mmr)}
                  </span>
                </div>
              );
            })
          : [...players]
              .sort((a, b) => b.money - a.money)
              .map((p, idx) => {
                const isMe = !p.isAI;
                const tok = TOKENS.find((t) => t.id === p.tokenId);
                return (
                  <div
                    key={p.id}
                    className="flex-between"
                    style={{
                      padding: '8px 10px',
                      borderRadius: 12,
                      background: isMe ? 'var(--accent-glow-faint)' : 'rgba(255,255,255,0.03)',
                      border: isMe ? '1px solid var(--accent-glow-soft)' : '1px solid rgba(255,255,255,0.06)',
                      boxShadow: isMe ? '0 0 16px -4px var(--accent-glow-soft)' : 'none'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span
                        style={{
                          width: 20,
                          height: 20,
                          borderRadius: '50%',
                          background: isMe
                            ? 'var(--accent-glow)'
                            : idx === 0
                            ? '#fbbf24'
                            : idx === 1
                            ? '#cbd5e1'
                            : '#b45309',
                          color: idx === 2 && !isMe ? '#fef3c7' : '#020617',
                          fontWeight: 900,
                          fontSize: 10,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center'
                        }}
                      >
                        {toFa(idx + 1)}
                      </span>
                      <span style={{ fontWeight: isMe ? 800 : 700, color: isMe ? '#fff' : '#e2e8f0' }}>
                        {tok?.symbol} {p.name.replace(` (${t('dashboard.leaderboard.aiLabel')})`, '')}
                      </span>
                    </div>
                    <span style={{ fontWeight: 800, color: isMe ? 'var(--accent-glow)' : '#fcd34d' }}>
                      {toFa(p.money)}
                    </span>
                  </div>
                );
              })}
      </div>
    </div>
  );
};
