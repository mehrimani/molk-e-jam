import React, { useMemo, useState } from 'react';
import type { LogEntry } from '@molk/contracts';
import { toFa } from '@molk/theme';
import { t } from '@molk/i18n';
import { filterBattleLogs, type BattleLogFilter } from '../lib/boardLayout';
import { getLogDotColor } from './boardDisplayHelpers';

export interface BattleLogPanelProps {
  logs: LogEntry[];
}

export const BattleLogPanel: React.FC<BattleLogPanelProps> = ({ logs }) => {
  const [logExpanded, setLogExpanded] = useState(true);
  const [logFilter, setLogFilter] = useState<BattleLogFilter>('all');
  const filteredLogs = useMemo(() => filterBattleLogs(logs, logFilter), [logs, logFilter]);

  return (
    <div className="tazhib-card battle-log-panel">
      <button
        type="button"
        className="battle-log-header"
        onClick={() => setLogExpanded((v) => !v)}
        aria-expanded={logExpanded}
      >
        <span className="gold-text" style={{ fontSize: 12.5, fontWeight: 900 }}>
          {t('board.battleLog.title', { count: toFa(logs.length) })}
        </span>
        <span style={{ fontSize: 11, color: '#cbd5e1' }}>
          {logExpanded ? t('board.battleLog.collapse') : t('board.battleLog.expand')}
        </span>
      </button>

      {logExpanded && (
        <>
          <div className="battle-log-filters">
            {(
              [
                ['all', t('board.battleLog.filterAll')],
                ['combat', t('board.battleLog.filterCombat')],
                ['economy', t('board.battleLog.filterEconomy')],
                ['alerts', t('board.battleLog.filterAlerts')]
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`battle-log-filter-chip ${logFilter === key ? 'active' : ''}`}
                onClick={() => setLogFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="battle-log-list">
            {filteredLogs.length === 0 ? (
              <div className="muted-sm" style={{ textAlign: 'center', padding: '10px 0' }}>
                {t('board.battleLog.empty')}
              </div>
            ) : (
              filteredLogs.slice(0, 40).map((entry) => (
                <div key={entry.id} className="battle-log-entry">
                  <span
                    className="battle-log-dot"
                    style={{ background: getLogDotColor(entry.type) }}
                  />
                  <span className="battle-log-cycle">{t('board.battleLog.cycleShort', { cycle: toFa(entry.cycle) })}</span>
                  <span className="battle-log-text">{entry.text}</span>
                </div>
              ))
            )}
          </div>
        </>
      )}
    </div>
  );
};
