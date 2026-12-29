import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { GameState, PlayerIntent } from '@molk/contracts';
import { t } from '@molk/i18n';
import { useAppTheme } from '@/shared/theme/ThemeProvider';
import { Badge, GoldButton, ModalSheet } from '@/shared/ui';

export interface CardDrawnModalProps {
  visible: boolean;
  pendingCard: NonNullable<GameState['pendingCard']>;
  tileLore?: string;
  onIntent: (intent: PlayerIntent) => void;
}

export function CardDrawnModal({
  visible,
  pendingCard,
  tileLore,
  onIntent
}: CardDrawnModalProps) {
  const { palette } = useAppTheme();
  const isChance = pendingCard.deckType === 'chance';
  const deckTitle = isChance
    ? t('mobile.board.cardDrawnChanceTitle')
    : t('mobile.board.cardDrawnChestTitle');
  const loreText =
    tileLore ??
    (isChance ? t('mobile.board.cardChanceLore') : t('mobile.board.cardChestLore'));

  return (
    <ModalSheet
      visible={visible}
      title={deckTitle}
      dismissible={false}
      onClose={() => undefined}
      footer={
        <View style={styles.footerActions}>
          {pendingCard.canSwap ? (
            <GoldButton
              label={t('modals.cardDrawn.swapButton')}
              onPress={() => onIntent({ type: 'SIMURGH_SWAP_CARD' })}
              variant="accent"
            />
          ) : null}
          <GoldButton
            label={t('modals.cardDrawn.resolveButton')}
            onPress={() => onIntent({ type: 'RESOLVE_CARD' })}
            variant="primary"
          />
        </View>
      }
    >
      <View
        style={[
          styles.cardFrame,
          { backgroundColor: palette.lapisCard, borderColor: palette.gold }
        ]}
      >
        <View style={styles.badgeWrap}>
          <Badge label={deckTitle} tone={isChance ? 'accent' : 'gold'} />
        </View>
        <Text style={[styles.title, { color: palette.goldBright }]}>
          {pendingCard.card.title}
        </Text>
        <Text style={[styles.lore, { color: palette.textMuted }]}>{loreText}</Text>

        <View
          style={[
            styles.effectBox,
            { backgroundColor: palette.lapisDeep, borderColor: palette.cardBorder }
          ]}
        >
          <Text style={[styles.effectLabel, { color: palette.accent }]}>
            {t('mobile.board.cardEffectLabel')}
          </Text>
          <Text style={[styles.effectText, { color: palette.textLight }]}>
            {pendingCard.card.text}
          </Text>
        </View>
      </View>

      {pendingCard.canSwap ? (
        <Text style={[styles.swapHint, { color: palette.accent }]}>
          {t('mobile.board.cardSwapAvailable')}
        </Text>
      ) : null}
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  cardFrame: {
    borderWidth: 1.5,
    borderRadius: 16,
    padding: 16,
    gap: 10
  },
  badgeWrap: {
    alignItems: 'center'
  },
  title: {
    fontSize: 18,
    fontWeight: '900',
    textAlign: 'center',
    lineHeight: 26
  },
  lore: {
    fontSize: 12.5,
    lineHeight: 19,
    textAlign: 'center'
  },
  effectBox: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 6,
    marginTop: 4
  },
  effectLabel: {
    fontSize: 11.5,
    fontWeight: '800',
    textAlign: 'center'
  },
  effectText: {
    fontSize: 13.5,
    fontWeight: '700',
    lineHeight: 21,
    textAlign: 'center'
  },
  swapHint: {
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 18
  },
  footerActions: {
    gap: 8
  }
});
