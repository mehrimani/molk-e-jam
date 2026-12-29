import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { GameState } from '@molk/contracts';
import { TILES, TOKENS } from '@molk/game-data';
import { COLORS, toFa } from '@molk/theme';
import { currentPlayer } from '@molk/engine';
import { t } from '@molk/i18n';

interface CoachProps {
  state: GameState;
  enabled: boolean;
  onToggle: () => void;
  onOpenEncyclopedia: () => void;
}

export const ContextualCoachBanner: React.FC<CoachProps> = ({
  state,
  enabled,
  onToggle,
  onOpenEncyclopedia
}) => {
  const player = currentPlayer(state);
  const token = TOKENS.find((tok) => tok.id === player.tokenId) || TOKENS[0];

  if (!enabled) {
    return (
      <View style={styles.collapsedRow}>
        <Pressable style={styles.smallBtn} onPress={onToggle}>
          <Text style={styles.smallBtnText}>{t('ui.coach.enableBtn')}</Text>
        </Pressable>
        <Pressable style={styles.smallBtn} onPress={onOpenEncyclopedia}>
          <Text style={styles.smallBtnText}>{t('ui.coach.fullGuideBtn')}</Text>
        </Pressable>
      </View>
    );
  }

  let title = t('ui.coach.defaultTitle');
  let body = '';

  switch (state.phase) {
    case 'pre_roll':
      title = t('ui.coach.preRollTitle', { name: player.name });
      body = player.inJail
        ? t('ui.coach.preRollJailBody')
        : t('ui.coach.preRollBody', { token: token.name, powerDesc: token.powerDesc });
      break;
    case 'dice_decision':
      title = t('ui.coach.diceDecisionTitle');
      body = t('ui.coach.diceDecisionBody');
      break;
    case 'landed_unowned': {
      const tile = TILES[player.position];
      title = t('ui.coach.unownedTitle', { tile: tile.name });
      body = t('ui.coach.unownedBody', { price: toFa(tile.price || 0) });
      break;
    }
    case 'rent_decision': {
      const pr = state.pendingRent;
      title = t('ui.coach.rentTitle');
      body = pr?.ownerOnTile
        ? t('ui.coach.rentDuelBody', { amount: toFa(pr.amount) })
        : t('ui.coach.rentPayBody', { amount: toFa(pr?.amount || 0) });
      break;
    }
    case 'duel_offer':
      title = t('ui.coach.duelOfferTitle');
      body = t('ui.coach.duelOfferBody');
      break;
    case 'duel_resolve':
      title = t('ui.coach.duelResolveTitle');
      body = t('ui.coach.duelResolveBody');
      break;
    case 'auction':
      title = t('ui.coach.auctionTitle');
      body = t('ui.coach.auctionBody');
      break;
    case 'post_action':
      title = t('ui.coach.postActionTitle');
      body = t('ui.coach.postActionBody');
      break;
    default:
      title = t('ui.coach.fallbackTitle');
      body = t('ui.coach.fallbackBody');
  }

  return (
    <View style={styles.coachBox}>
      <View style={styles.coachHeader}>
        <Text style={styles.coachTitle}>🧭 {title}</Text>
        <View style={styles.coachActions}>
          <Pressable style={styles.smallBtn} onPress={onOpenEncyclopedia}>
            <Text style={styles.smallBtnText}>{t('ui.coach.guideShortBtn')}</Text>
          </Pressable>
          <Pressable style={styles.smallBtn} onPress={onToggle}>
            <Text style={styles.smallBtnText}>{t('ui.coach.hideBtn')}</Text>
          </Pressable>
        </View>
      </View>
      <Text style={styles.coachBody}>{body}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  coachBox: {
    backgroundColor: 'rgba(22, 43, 71, 0.94)',
    borderWidth: 1,
    borderColor: COLORS.gold,
    borderRadius: 10,
    padding: 10,
    gap: 6
  },
  coachHeader: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap'
  },
  coachTitle: {
    color: COLORS.goldBright,
    fontWeight: '800',
    fontSize: 12.5,
    textAlign: 'right'
  },
  coachBody: {
    color: COLORS.textLight,
    fontSize: 11.5,
    lineHeight: 19,
    textAlign: 'right'
  },
  coachActions: {
    flexDirection: 'row-reverse',
    gap: 6
  },
  collapsedRow: {
    flexDirection: 'row-reverse',
    gap: 8,
    justifyContent: 'flex-start'
  },
  smallBtn: {
    backgroundColor: 'rgba(212, 168, 67, 0.16)',
    borderWidth: 1,
    borderColor: COLORS.goldDim,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4
  },
  smallBtnText: {
    color: COLORS.goldBright,
    fontSize: 11,
    fontWeight: '700'
  }
});
