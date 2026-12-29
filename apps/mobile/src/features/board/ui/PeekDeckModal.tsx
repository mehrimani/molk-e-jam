import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { GameState, PlayerIntent } from '@molk/contracts';
import { t } from '@molk/i18n';
import { useAppTheme } from '@/shared/theme/ThemeProvider';
import { formatFaNumber } from '@/shared/lib/persianFormat';
import { Badge, GoldButton, ModalSheet } from '@/shared/ui';
import { moveCardIndex } from '../lib/peekDeck';

export interface PeekDeckModalProps {
  visible: boolean;
  peekModal: NonNullable<GameState['peekModal']>;
  onIntent: (intent: PlayerIntent) => void;
}

export function PeekDeckModal({ visible, peekModal, onIntent }: PeekDeckModalProps) {
  const { palette } = useAppTheme();
  const [orderedIds, setOrderedIds] = useState<string[]>(() =>
    peekModal.cards.map((card) => card.id)
  );

  const deckSignature = `${peekModal.deckType}:${peekModal.cards.map((card) => card.id).join(',')}`;

  useEffect(() => {
    setOrderedIds(peekModal.cards.map((card) => card.id));
    // Reset local order only when the inspected deck or cards change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deckSignature]);

  const cardById = useMemo(
    () => new Map(peekModal.cards.map((card) => [card.id, card])),
    [peekModal.cards]
  );

  const deckLabel =
    peekModal.deckType === 'chance'
      ? t('modals.peekDeck.chanceDeck')
      : t('modals.peekDeck.chestDeck');

  return (
    <ModalSheet
      visible={visible}
      title={t('modals.peekDeck.title', { deck: deckLabel })}
      dismissible={false}
      onClose={() => undefined}
      footer={
        <GoldButton
          label={t('modals.peekDeck.confirmButton')}
          onPress={() =>
            onIntent({
              type: 'REORDER_PEEKED',
              deckType: peekModal.deckType,
              orderedIds
            })
          }
          variant="primary"
        />
      }
    >
      <Text style={[styles.subtitle, { color: palette.textMuted }]}>
        {t('modals.peekDeck.subtitle')}
      </Text>

      <View style={styles.list}>
        {orderedIds.map((cardId, idx) => {
          const card = cardById.get(cardId);
          if (!card) return null;
          const isFirst = idx === 0;
          const isLast = idx === orderedIds.length - 1;

          return (
            <View
              key={cardId}
              style={[
                styles.cardRow,
                {
                  backgroundColor: palette.lapisCard,
                  borderColor: isFirst ? palette.gold : palette.cardBorder
                }
              ]}
            >
              <View style={styles.cardBody}>
                <View style={styles.cardHeader}>
                  <Badge
                    label={t('mobile.board.peekOrderPosition', {
                      index: formatFaNumber(idx + 1)
                    })}
                    tone={isFirst ? 'gold' : 'neutral'}
                  />
                </View>
                <Text style={[styles.cardTitle, { color: palette.goldBright }]}>
                  {card.title}
                </Text>
                <Text style={[styles.cardText, { color: palette.textLight }]}>
                  {card.text}
                </Text>
              </View>

              <View style={styles.controls}>
                <GoldButton
                  label={t('mobile.board.moveCardUp')}
                  onPress={() => setOrderedIds((prev) => moveCardIndex(prev, idx, idx - 1))}
                  disabled={isFirst}
                  variant="secondary"
                  compact
                  style={styles.moveBtn}
                />
                <GoldButton
                  label={t('mobile.board.moveCardDown')}
                  onPress={() => setOrderedIds((prev) => moveCardIndex(prev, idx, idx + 1))}
                  disabled={isLast}
                  variant="secondary"
                  compact
                  style={styles.moveBtn}
                />
              </View>
            </View>
          );
        })}
      </View>
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  subtitle: {
    fontSize: 12.5,
    fontWeight: '700',
    lineHeight: 19,
    textAlign: 'center'
  },
  list: {
    gap: 10
  },
  cardRow: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10
  },
  cardBody: {
    flex: 1,
    gap: 5
  },
  cardHeader: {
    flexDirection: 'row'
  },
  cardTitle: {
    fontSize: 13.5,
    fontWeight: '900'
  },
  cardText: {
    fontSize: 12,
    lineHeight: 18
  },
  controls: {
    gap: 6,
    width: 82
  },
  moveBtn: {
    minHeight: 38,
    paddingHorizontal: 8
  }
});
