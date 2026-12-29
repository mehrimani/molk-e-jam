import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { ActiveLiveEventResponse } from '@molk/contracts';
import { t } from '@molk/i18n';
import { useAppTheme } from '@/shared/theme/ThemeProvider';
import { formatCountdownFa, formatFaNumber } from '@/shared/lib/persianFormat';
import { Badge, GoldButton, ProgressBar, TazhibCard } from '@/shared/ui';

export interface LiveEventWidgetProps {
  data: ActiveLiveEventResponse;
  tickOffsetSeconds: number;
  busy: boolean;
  onPlay: (eventId: string) => void;
  onClaimMilestone: (eventId: string, index: number) => void;
}

export function LiveEventWidget({
  data,
  tickOffsetSeconds,
  busy,
  onPlay,
  onClaimMilestone
}: LiveEventWidgetProps) {
  const { palette } = useAppTheme();
  if (!data.active || !data.event) return null;

  const ev = data.event;
  const rem = Math.max(0, ev.remainingSeconds - tickOffsetSeconds);
  const pct = ev.maxPoints > 0 ? Math.min(100, (ev.epicPoints / ev.maxPoints) * 100) : 0;
  const claimable = ev.milestones.find((m) => m.unlocked && !m.claimed);

  return (
    <TazhibCard accentBorder>
      <View style={styles.header}>
        <Text style={[styles.title, { color: palette.goldBright }]} numberOfLines={1}>
          {ev.titleFa}
        </Text>
        <Badge label={formatCountdownFa(rem)} tone="warning" />
      </View>
      <Text style={[styles.subtitle, { color: palette.textMuted }]}>{ev.subtitleFa}</Text>
      <ProgressBar percent={pct} tone="accent" />
      <Text style={[styles.points, { color: palette.textLight }]}>
        {formatFaNumber(ev.epicPoints)} / {formatFaNumber(ev.maxPoints)}
      </Text>
      <View style={styles.actions}>
        <GoldButton
          label={t('mobile.common.play')}
          onPress={() => onPlay(ev.id)}
          compact
          loading={busy}
          style={styles.flex}
        />
        {claimable ? (
          <GoldButton
            label={t('mobile.common.claim')}
            onPress={() => onClaimMilestone(ev.id, claimable.index)}
            compact
            variant="accent"
            loading={busy}
            style={styles.flex}
          />
        ) : null}
      </View>
    </TazhibCard>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  title: { flex: 1, fontSize: 15, fontWeight: '900' },
  subtitle: { fontSize: 12, lineHeight: 17 },
  points: { fontSize: 11.5, fontWeight: '800' },
  actions: { flexDirection: 'row', gap: 8 },
  flex: { flex: 1 }
});
