import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { ChestOverviewDto } from '@molk/contracts';
import { t } from '@molk/i18n';
import { useAppTheme } from '@/shared/theme/ThemeProvider';
import { formatCountdownFa, formatFaNumber } from '@/shared/lib/persianFormat';
import { Badge, GoldButton, TazhibCard } from '@/shared/ui';

export interface RoyalChestsWidgetProps {
  chests: ChestOverviewDto;
  tickOffsetSeconds: number;
  busyId: string | null;
  onOpenFree: () => void;
  onStartVictory: (chestId: string) => void;
  onOpenVictory: (chestId: string) => void;
  onSpeedupVictory: (chestId: string) => void;
}

export function RoyalChestsWidget({
  chests,
  tickOffsetSeconds,
  busyId,
  onOpenFree,
  onStartVictory,
  onOpenVictory,
  onSpeedupVictory
}: RoyalChestsWidgetProps) {
  const { palette } = useAppTheme();
  const freeRem = Math.max(0, chests.freeChest.remainingSeconds - tickOffsetSeconds);

  return (
    <TazhibCard>
      <Text style={[styles.title, { color: palette.goldBright }]}>{t('mobile.dashboard.chestsTitle')}</Text>

      <View style={[styles.freeRow, { backgroundColor: palette.lapisCard, borderColor: palette.cardBorderStrong }]}>
        <View style={styles.meta}>
          <Text style={[styles.name, { color: palette.textLight }]}>{t('mobile.dashboard.freeChest')}</Text>
          <Text style={[styles.timer, { color: palette.accent }]}>
            {chests.freeChest.isReady ? formatFaNumber(chests.freeChest.charges) : formatCountdownFa(freeRem)}
          </Text>
        </View>
        <GoldButton
          label={t('mobile.dashboard.openNow')}
          onPress={onOpenFree}
          compact
          disabled={!chests.freeChest.isReady}
          loading={busyId === 'free'}
        />
      </View>

      <View style={styles.grid}>
        {Array.from({ length: chests.maxVictorySlots }).map((_, idx) => {
          const chest = chests.victoryChests.find((c) => c.slotIndex === idx);
          if (!chest) {
            return (
              <View
                key={idx}
                style={[styles.slot, { backgroundColor: palette.lapisCard, borderColor: palette.cardBorder }]}
              >
                <Text style={[styles.emptySlot, { color: palette.textMuted }]}>
                  {t('mobile.dashboard.chestSlot', { index: formatFaNumber(idx + 1) })}
                </Text>
              </View>
            );
          }

          const rem = Math.max(0, chest.remainingSeconds - tickOffsetSeconds);
          const ready = chest.status === 'ready' || (chest.status === 'unlocking' && rem === 0);

          return (
            <View
              key={chest.id}
              style={[styles.slot, { backgroundColor: palette.lapisCard, borderColor: ready ? palette.success : palette.cardBorder }]}
            >
              <Text style={[styles.name, { color: palette.goldBright }]} numberOfLines={1}>
                {chest.tierNameFa}
              </Text>
              {ready ? (
                <GoldButton
                  label={t('mobile.dashboard.openNow')}
                  onPress={() => onOpenVictory(chest.id)}
                  compact
                  loading={busyId === chest.id}
                />
              ) : chest.status === 'locked' ? (
                <GoldButton
                  label={t('mobile.dashboard.startUnlock')}
                  onPress={() => onStartVictory(chest.id)}
                  compact
                  variant="secondary"
                  loading={busyId === chest.id}
                />
              ) : (
                <>
                  <Badge label={formatCountdownFa(rem)} tone="warning" />
                  <GoldButton
                    label={t('mobile.dashboard.speedup', { cost: formatFaNumber(chest.speedupGemCost) })}
                    onPress={() => onSpeedupVictory(chest.id)}
                    compact
                    variant="ghost"
                    loading={busyId === chest.id}
                  />
                </>
              )}
            </View>
          );
        })}
      </View>
    </TazhibCard>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 15, fontWeight: '900' },
  freeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 12,
    padding: 10
  },
  meta: { gap: 2 },
  name: { fontSize: 12.5, fontWeight: '800' },
  timer: { fontSize: 11.5, fontWeight: '900' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between' },
  slot: {
    width: '48%',
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    gap: 6,
    minHeight: 84,
    justifyContent: 'center'
  },
  emptySlot: { fontSize: 11.5, fontWeight: '700', textAlign: 'center' }
});
