import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { GameState, PlayerIntent } from '@molk/contracts';
import { t } from '@molk/i18n';
import { useAppTheme } from '@/shared/theme/ThemeProvider';
import { formatFaNumber } from '@/shared/lib/persianFormat';
import { Badge, GoldButton } from '@/shared/ui';
import {
  PACT_EARLY_BREAK_PENALTY,
  canFormPact,
  evaluateBreakPact,
  findActivePact,
  getActivePactsForPlayer,
  getTradeablePartners
} from '../lib/tradePact';

export interface PactSectionProps {
  state: GameState;
  myPlayerId: string;
  isMyTurn: boolean;
  onIntent: (intent: PlayerIntent) => void;
}

export function PactSection({ state, myPlayerId, isMyTurn, onIntent }: PactSectionProps) {
  const { palette } = useAppTheme();
  const [confirmBreakPartnerId, setConfirmBreakPartnerId] = useState<string | null>(null);

  const partners = getTradeablePartners(state, myPlayerId);
  const activePacts = getActivePactsForPlayer(state, myPlayerId);
  const confirmPartner = confirmBreakPartnerId
    ? state.players.find((p) => p.id === confirmBreakPartnerId)
    : undefined;
  const breakCheck = confirmBreakPartnerId
    ? evaluateBreakPact(state, myPlayerId, confirmBreakPartnerId)
    : null;

  return (
    <View style={styles.wrap}>
      <Text style={[styles.desc, { color: palette.textMuted }]}>
        {t('mobile.tradePact.pactDescription')}
      </Text>

      {state.mode !== 'advanced' ? (
        <View
          style={[
            styles.noticeBox,
            { backgroundColor: palette.accentFaint, borderColor: palette.accent }
          ]}
        >
          <Text style={[styles.noticeText, { color: palette.accent }]}>
            {t('mobile.tradePact.pactClassicNotice')}
          </Text>
        </View>
      ) : null}

      {!isMyTurn ? (
        <Text style={[styles.hint, { color: palette.goldBright }]}>
          {t('mobile.tradePact.onlyYourTurn')}
        </Text>
      ) : null}

      {confirmPartner && breakCheck?.ok ? (
        <View
          style={[
            styles.confirmCard,
            { backgroundColor: palette.lapisCard, borderColor: palette.crimsonBright }
          ]}
        >
          <Text style={[styles.confirmTitle, { color: palette.crimsonBright }]}>
            {t('mobile.tradePact.breakConfirmTitle')}
          </Text>
          <Text style={[styles.confirmBody, { color: palette.textLight }]}>
            {t('mobile.tradePact.breakConfirmBody', {
              name: confirmPartner.name,
              penalty: formatFaNumber(breakCheck.penalty)
            })}
          </Text>
          {breakCheck.willTriggerDebt ? (
            <Text style={[styles.debtWarn, { color: palette.goldBright }]}>
              {t('mobile.tradePact.breakDebtWarning', {
                penalty: formatFaNumber(breakCheck.penalty)
              })}
            </Text>
          ) : null}
          <View style={styles.confirmActions}>
            <GoldButton
              label={t('mobile.tradePact.breakConfirmButton', {
                penalty: formatFaNumber(PACT_EARLY_BREAK_PENALTY)
              })}
              onPress={() => {
                onIntent({ type: 'BREAK_PACT', partnerId: confirmPartner.id });
                setConfirmBreakPartnerId(null);
              }}
              disabled={!isMyTurn}
              variant="danger"
              compact
              style={styles.flex}
            />
            <GoldButton
              label={t('mobile.common.cancel')}
              onPress={() => setConfirmBreakPartnerId(null)}
              variant="secondary"
              compact
              style={styles.cancelBtn}
            />
          </View>
        </View>
      ) : null}

      <Text style={[styles.sectionTitle, { color: palette.goldBright }]}>
        {t('mobile.tradePact.activePactsTitle')}
      </Text>
      {activePacts.length === 0 ? (
        <Text style={[styles.empty, { color: palette.textMuted }]}>
          {t('mobile.tradePact.noActivePacts')}
        </Text>
      ) : (
        activePacts.map((pact) => (
          <View
            key={pact.partnerId}
            style={[
              styles.rowCard,
              { backgroundColor: palette.lapisCard, borderColor: palette.accent }
            ]}
          >
            <View style={styles.meta}>
              <Text style={[styles.name, { color: palette.textLight }]}>{pact.partnerName}</Text>
              <Badge
                label={t('mobile.tradePact.pactRoundsRemaining', {
                  rounds: formatFaNumber(pact.roundsRemaining)
                })}
                tone="success"
              />
            </View>
            <GoldButton
              label={t('mobile.tradePact.pactActionBreak')}
              onPress={() => setConfirmBreakPartnerId(pact.partnerId)}
              disabled={!isMyTurn}
              variant="danger"
              compact
            />
          </View>
        ))
      )}

      {partners.map((partner) => {
        const active = findActivePact(state, myPlayerId, partner.id);
        if (active) return null;
        const formCheck = canFormPact(state, myPlayerId, partner.id);
        return (
          <View
            key={partner.id}
            style={[
              styles.rowCard,
              { backgroundColor: palette.lapisCard, borderColor: palette.cardBorder }
            ]}
          >
            <View style={styles.meta}>
              <Text style={[styles.name, { color: palette.textLight }]}>{partner.name}</Text>
              <Text style={[styles.sub, { color: palette.textMuted }]}>
                {t('mobile.tradePact.pactInactive')}
              </Text>
            </View>
            <GoldButton
              label={t('mobile.tradePact.pactActionForm')}
              onPress={() => onIntent({ type: 'FORM_PACT', partnerId: partner.id })}
              disabled={!isMyTurn || !formCheck.ok}
              compact
              variant="primary"
            />
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  desc: { fontSize: 12, lineHeight: 18 },
  noticeBox: { borderWidth: 1, borderRadius: 10, padding: 10 },
  noticeText: { fontSize: 12, fontWeight: '700', textAlign: 'right' },
  hint: { fontSize: 11.5, fontWeight: '700', textAlign: 'right' },
  sectionTitle: { fontSize: 13, fontWeight: '900', textAlign: 'right', marginTop: 2 },
  empty: { fontSize: 12, textAlign: 'right' },
  rowCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8
  },
  meta: { flex: 1, gap: 4, alignItems: 'flex-start' },
  name: { fontSize: 13, fontWeight: '800' },
  sub: { fontSize: 11 },
  confirmCard: { borderWidth: 1.5, borderRadius: 12, padding: 12, gap: 8 },
  confirmTitle: { fontSize: 13, fontWeight: '900', textAlign: 'right' },
  confirmBody: { fontSize: 12, lineHeight: 18, textAlign: 'right' },
  debtWarn: { fontSize: 11.5, fontWeight: '800', textAlign: 'right' },
  confirmActions: { flexDirection: 'row', gap: 8 },
  flex: { flex: 1 },
  cancelBtn: { minWidth: 80 }
});
