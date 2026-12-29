import React, { useEffect, useState } from 'react';
import type { ChestOverviewDto, OpenChestResponseDto, WalletSnapshot } from '@molk/contracts';
import { t } from '@molk/i18n';
import { toFa } from '@molk/theme';
import {
  fetchChests,
  openFreeChest,
  openVictoryChest,
  speedupVictoryChest,
  startVictoryChest
} from '../../chests/api/chestClient';
import { formatCountdownFa } from '../../../shared/lib/persianFormat';
import { FarrahGem3DSvg } from '../../../shared/ui/TazhibSvgs';

interface RoyalChestsCardProps {
  chests?: ChestOverviewDto | null;
  assetUrls: Record<string, string>;
  onChestsUpdated?: (overview: ChestOverviewDto) => void;
  onWalletUpdated?: (wallet: WalletSnapshot) => void;
}

export const RoyalChestsCard: React.FC<RoyalChestsCardProps> = ({
  chests,
  assetUrls,
  onChestsUpdated,
  onWalletUpdated
}) => {
  const [elapsedSinceSync, setElapsedSinceSync] = useState(0);
  const [chestBusy, setChestBusy] = useState(false);
  const [chestError, setChestError] = useState<string | null>(null);
  const [lastChestReward, setLastChestReward] = useState<OpenChestResponseDto | null>(null);

  useEffect(() => {
    setElapsedSinceSync(0);
    const id = setInterval(() => {
      setElapsedSinceSync((s) => s + 1);
    }, 1000);
    return () => clearInterval(id);
  }, [chests?.serverNowUtc]);

  const activeUnlockingChest = chests?.victoryChests.find((c) => c.status === 'unlocking') ?? null;
  const activeReadyChest = chests?.victoryChests.find((c) => c.status === 'ready') ?? null;
  const freeRemaining = chests
    ? Math.max(0, chests.freeChest.remainingSeconds - elapsedSinceSync)
    : 3 * 3600 + 42 * 60 + 18;
  const activeChestRemaining = activeUnlockingChest
    ? Math.max(0, activeUnlockingChest.remainingSeconds - elapsedSinceSync)
    : 0;
  const primaryDisplaySec = activeUnlockingChest ? activeChestRemaining : freeRemaining;

  const handleOpenFreeChest = async () => {
    if (chestBusy) return;
    setChestBusy(true);
    setChestError(null);
    try {
      const res = await openFreeChest();
      setLastChestReward(res);
      onChestsUpdated?.(res.overview);
      onWalletUpdated?.(res.wallet);
    } catch (err) {
      setChestError(err instanceof Error ? err.message : t('dashboard.chests.openError'));
    } finally {
      setChestBusy(false);
    }
  };

  const handleStartVictoryChest = async (chestId: string) => {
    if (chestBusy) return;
    setChestBusy(true);
    setChestError(null);
    try {
      await startVictoryChest(chestId);
      const refreshed = await fetchChests();
      onChestsUpdated?.(refreshed);
    } catch (err) {
      setChestError(err instanceof Error ? err.message : t('dashboard.chests.startError'));
    } finally {
      setChestBusy(false);
    }
  };

  const handleOpenVictoryChest = async (chestId: string) => {
    if (chestBusy) return;
    setChestBusy(true);
    setChestError(null);
    try {
      const res = await openVictoryChest(chestId);
      setLastChestReward(res);
      onChestsUpdated?.(res.overview);
      onWalletUpdated?.(res.wallet);
    } catch (err) {
      setChestError(err instanceof Error ? err.message : t('dashboard.chests.openError'));
    } finally {
      setChestBusy(false);
    }
  };

  const handleSpeedupVictoryChest = async (chestId: string) => {
    if (chestBusy) return;
    setChestBusy(true);
    setChestError(null);
    try {
      const res = await speedupVictoryChest(chestId);
      onChestsUpdated?.(res.overview);
      onWalletUpdated?.(res.wallet);
    } catch (err) {
      setChestError(err instanceof Error ? err.message : t('dashboard.chests.speedupError'));
    } finally {
      setChestBusy(false);
    }
  };

  return (
    <div className="tazhib-card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10, overflow: 'visible' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <div className="relic-slot" style={{ width: 52, height: 52, flexShrink: 0 }}>
          {assetUrls.token_jam && <img src={assetUrls.token_jam} alt={t('dashboard.chests.defaultTitle')} />}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="flex-between" style={{ gap: 6 }}>
            <div style={{ fontSize: 10, fontWeight: 700, color: 'rgba(252,211,77,0.92)' }}>
              {activeUnlockingChest
                ? activeUnlockingChest.tierNameFa
                : activeReadyChest
                ? t('dashboard.chests.readyTitle', { name: activeReadyChest.tierNameFa })
                : t('dashboard.chests.defaultTitle')}
            </div>
            {chests && (
              <span style={{ fontSize: 10, color: '#94a3b8' }}>
                {t('dashboard.chests.freeCharges', {
                  charges: toFa(chests.freeChest.charges),
                  maxCharges: toFa(chests.freeChest.maxCharges)
                })}
              </span>
            )}
          </div>
          <div className="flex-between" style={{ marginTop: 2, gap: 8 }}>
            <div style={{ fontSize: 20, fontWeight: 900, color: '#fff', letterSpacing: 1.5, fontVariantNumeric: 'tabular-nums' }}>
              {activeReadyChest
                ? t('dashboard.chests.readyToOpen')
                : chests && chests.freeChest.isReady && !activeUnlockingChest
                ? t('dashboard.chests.readyToOpen')
                : formatCountdownFa(primaryDisplaySec)}
            </div>
            {chests && chests.freeChest.isReady && (
              <button
                type="button"
                disabled={chestBusy}
                onClick={handleOpenFreeChest}
                className="cta-luminous"
                style={{ padding: '4px 10px', borderRadius: 999, fontSize: 10, fontWeight: 800 }}
              >
                {t('dashboard.chests.openFree')}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 4 Victory Chest Slots */}
      {chests && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
          {[0, 1, 2, 3].map((slotIdx) => {
            const slotChest = chests.victoryChests.find((c) => c.slotIndex === slotIdx);
            if (!slotChest) {
              return (
                <div
                  key={slotIdx}
                  style={{
                    padding: '6px 4px',
                    borderRadius: 10,
                    border: '1px dashed rgba(255,255,255,0.14)',
                    textAlign: 'center',
                    fontSize: 9,
                    color: '#64748b'
                  }}
                >
                  {t('dashboard.chests.emptySlot', { slot: toFa(slotIdx + 1) })}
                </div>
              );
            }
            const slotRem = Math.max(0, slotChest.remainingSeconds - elapsedSinceSync);
            const isReady = slotChest.status === 'ready' || (slotChest.status === 'unlocking' && slotRem === 0);
            return (
              <div
                key={slotChest.id}
                style={{
                  padding: '6px 4px',
                  borderRadius: 10,
                  background: isReady ? 'rgba(16,185,129,0.16)' : 'rgba(251,191,36,0.08)',
                  border: isReady
                    ? '1px solid rgba(52,211,153,0.5)'
                    : '1px solid rgba(251,191,36,0.28)',
                  textAlign: 'center',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4
                }}
              >
                <span style={{ fontSize: 9, fontWeight: 800, color: '#fde68a' }}>
                  {slotChest.tierNameFa.replace(`${t('dashboard.chests.tierNamePrefix')} `, '')}
                </span>
                {slotChest.status === 'locked' && (
                  <button
                    type="button"
                    disabled={chestBusy}
                    onClick={() => handleStartVictoryChest(slotChest.id)}
                    style={{
                      fontSize: 9,
                      fontWeight: 700,
                      padding: '2px 4px',
                      borderRadius: 6,
                      border: '1px solid rgba(252,211,77,0.45)',
                      background: 'rgba(245,158,11,0.18)',
                      color: '#fef3c7',
                      cursor: 'pointer'
                    }}
                  >
                    {t('dashboard.chests.start')}
                  </button>
                )}
                {slotChest.status === 'unlocking' && !isReady && (
                  <>
                    <span style={{ fontSize: 9, color: '#e2e8f0', fontVariantNumeric: 'tabular-nums' }}>
                      {formatCountdownFa(slotRem)}
                    </span>
                    <button
                      type="button"
                      disabled={chestBusy}
                      onClick={() => handleSpeedupVictoryChest(slotChest.id)}
                      style={{
                        fontSize: 8,
                        fontWeight: 700,
                        padding: '2px 4px',
                        borderRadius: 6,
                        border: '1px solid rgba(56,189,248,0.45)',
                        background: 'rgba(14,165,233,0.18)',
                        color: '#bae6fd',
                        cursor: 'pointer'
                      }}
                    >
                      {t('dashboard.chests.speedup', { cost: toFa(slotChest.speedupGemCost) })}
                    </button>
                  </>
                )}
                {isReady && (
                  <button
                    type="button"
                    disabled={chestBusy}
                    onClick={() => handleOpenVictoryChest(slotChest.id)}
                    style={{
                      fontSize: 9,
                      fontWeight: 800,
                      padding: '2px 4px',
                      borderRadius: 6,
                      border: 'none',
                      background: '#34d399',
                      color: '#020617',
                      cursor: 'pointer'
                    }}
                  >
                    {t('dashboard.chests.open')}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {lastChestReward && (
        <div
          style={{
            fontSize: 10,
            padding: '6px 10px',
            borderRadius: 10,
            background: 'rgba(16,185,129,0.12)',
            border: '1px solid rgba(52,211,153,0.32)',
            color: '#d1fae5'
          }}
        >
          {t('dashboard.chests.rewardSummary', {
            gold: toFa(lastChestReward.totalTreasuryGoldAwarded),
            cosmeticName: lastChestReward.cosmetic.nameFa
          })}
          {lastChestReward.cosmetic.isDuplicate && (
            <span style={{ color: '#fde68a' }}>
              {' '}{t('dashboard.chests.duplicateBonus', {
                gold: toFa(lastChestReward.cosmetic.duplicateGoldAwarded)
              })}
            </span>
          )}
        </div>
      )}

      {chestError && (
        <div style={{ fontSize: 10, color: '#fda4af' }}>{chestError}</div>
      )}

      {/* 3D POP-OUT FACETED FARRAH JEWEL */}
      <FarrahGem3DSvg />
    </div>
  );
};
