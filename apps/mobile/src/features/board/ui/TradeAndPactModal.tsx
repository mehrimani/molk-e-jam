import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { GameState, PlayerIntent } from '@molk/contracts';
import { t, td } from '@molk/i18n';
import { useAppTheme } from '@/shared/theme/ThemeProvider';
import { formatFaNumber } from '@/shared/lib/persianFormat';
import { GoldButton, ModalSheet } from '@/shared/ui';
import {
  getActivePactsForPlayer,
  getTradeablePartners,
  getTradeableTiles,
  parseGoldAmount,
  validateTradeDraft
} from '../lib/tradePact';
import { PactSection } from './PactSection';
import { TradeSideBox } from './TradeSideBox';

type ModalTab = 'trade' | 'pact';

export interface TradeAndPactModalProps {
  visible: boolean;
  state: GameState;
  myPlayerId: string;
  onClose: () => void;
  onIntent: (intent: PlayerIntent) => void;
}

export function TradeAndPactModal({
  visible,
  state,
  myPlayerId,
  onClose,
  onIntent
}: TradeAndPactModalProps) {
  const { palette } = useAppTheme();
  const [tab, setTab] = useState<ModalTab>('trade');
  const [partnerId, setPartnerId] = useState<string>('');
  const [offerText, setOfferText] = useState<string>('0');
  const [requestText, setRequestText] = useState<string>('0');
  const [offerTileIds, setOfferTileIds] = useState<number[]>([]);
  const [requestTileIds, setRequestTileIds] = useState<number[]>([]);

  const me = state.players.find((p) => p.id === myPlayerId);
  const isMyTurn = state.players[state.currentPlayerIndex]?.id === myPlayerId;
  const partners = useMemo(() => getTradeablePartners(state, myPlayerId), [state, myPlayerId]);
  const activePactCount = useMemo(
    () => getActivePactsForPlayer(state, myPlayerId).length,
    [state, myPlayerId]
  );

  useEffect(() => {
    if (!partners.some((p) => p.id === partnerId)) {
      setPartnerId(partners[0]?.id ?? '');
      setRequestTileIds([]);
      setRequestText('0');
    }
  }, [partnerId, partners]);

  const selectedPartner = partners.find((p) => p.id === partnerId) ?? partners[0] ?? null;
  const myDeeds = useMemo(() => getTradeableTiles(state, myPlayerId), [state, myPlayerId]);
  const partnerDeeds = useMemo(
    () => (selectedPartner ? getTradeableTiles(state, selectedPartner.id) : []),
    [state, selectedPartner]
  );

  const parsedOffer = parseGoldAmount(offerText);
  const parsedRequest = parseGoldAmount(requestText);
  const validation = useMemo(
    () =>
      validateTradeDraft(state, myPlayerId, {
        toId: selectedPartner?.id ?? '',
        offerMoney: parsedOffer,
        requestMoney: parsedRequest,
        offerTileIds,
        requestTileIds
      }),
    [state, myPlayerId, selectedPartner, parsedOffer, parsedRequest, offerTileIds, requestTileIds]
  );

  const toggleTile = (list: number[], tileId: number, setter: (next: number[]) => void) => {
    setter(list.includes(tileId) ? list.filter((id) => id !== tileId) : [...list, tileId]);
  };

  const handleSubmitTrade = () => {
    if (!selectedPartner || !validation.ok || !isMyTurn || parsedOffer === null || parsedRequest === null) {
      return;
    }
    onIntent({
      type: 'TRADE',
      toId: selectedPartner.id,
      offerMoney: parsedOffer,
      requestMoney: parsedRequest,
      offerTileIds,
      requestTileIds
    });
    setOfferText('0');
    setRequestText('0');
    setOfferTileIds([]);
    setRequestTileIds([]);
    onClose();
  };

  const visibleErrors = validation.errors.filter((code) => code !== 'empty_trade');

  return (
    <ModalSheet visible={visible} title={t('mobile.board.tradePactTitle')} onClose={onClose}>
      <View style={styles.tabRow}>
        {(['trade', 'pact'] as const).map((key) => {
          const active = tab === key;
          const label =
            key === 'trade'
              ? t('mobile.tradePact.tabTrade')
              : t('mobile.tradePact.tabPact', { count: formatFaNumber(activePactCount) });
          return (
            <Pressable
              key={key}
              onPress={() => setTab(key)}
              style={[
                styles.tabBtn,
                {
                  backgroundColor: active ? palette.goldBright : palette.lapisCard,
                  borderColor: active ? palette.goldDeep : palette.cardBorder
                }
              ]}
            >
              <Text style={[styles.tabText, { color: active ? palette.ink : palette.textLight }]}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {tab === 'pact' ? (
        <PactSection state={state} myPlayerId={myPlayerId} isMyTurn={isMyTurn} onIntent={onIntent} />
      ) : partners.length === 0 ? (
        <Text style={[styles.muted, { color: palette.textMuted }]}>
          {t('mobile.tradePact.noOpponents')}
        </Text>
      ) : (
        <View style={styles.section}>
          {!isMyTurn ? (
            <Text style={[styles.warn, { color: palette.goldBright }]}>
              {t('mobile.tradePact.onlyYourTurn')}
            </Text>
          ) : null}

          <Text style={[styles.label, { color: palette.textMuted }]}>
            {t('mobile.tradePact.selectOpponent')}
          </Text>
          <View style={styles.chipWrap}>
            {partners.map((p) => {
              const selected = selectedPartner?.id === p.id;
              return (
                <Pressable
                  key={p.id}
                  onPress={() => {
                    setPartnerId(p.id);
                    setRequestTileIds([]);
                    setRequestText('0');
                  }}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: selected ? palette.goldDim : palette.lapisCard,
                      borderColor: selected ? palette.goldBright : palette.cardBorder
                    }
                  ]}
                >
                  <Text style={[styles.chipText, { color: selected ? palette.goldBright : palette.textLight }]}>
                    {t('mobile.tradePact.opponentChip', { name: p.name, money: formatFaNumber(p.money) })}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <TradeSideBox
            title={t('mobile.tradePact.yourOffer', { max: formatFaNumber(me?.money ?? 0) })}
            deedsLabel={t('mobile.tradePact.yourDeeds')}
            amountText={offerText}
            onChangeAmount={setOfferText}
            deeds={myDeeds}
            selectedTileIds={offerTileIds}
            onToggleTile={(id) => toggleTile(offerTileIds, id, setOfferTileIds)}
            accentTone="gold"
          />

          {selectedPartner ? (
            <TradeSideBox
              title={t('mobile.tradePact.partnerRequest', {
                name: selectedPartner.name,
                max: formatFaNumber(selectedPartner.money)
              })}
              deedsLabel={t('mobile.tradePact.partnerDeeds')}
              amountText={requestText}
              onChangeAmount={setRequestText}
              deeds={partnerDeeds}
              selectedTileIds={requestTileIds}
              onToggleTile={(id) => toggleTile(requestTileIds, id, setRequestTileIds)}
              accentTone="accent"
            />
          ) : null}

          <Text style={[styles.hint, { color: palette.textMuted }]}>{t('mobile.tradePact.deedHint')}</Text>
          {visibleErrors.map((code) => (
            <Text key={code} style={[styles.errorText, { color: palette.crimsonBright }]}>
              {td(`mobile.tradePact.errors.${code}`, undefined, t('errors.requestFailed'))}
            </Text>
          ))}
          <GoldButton
            label={t('mobile.tradePact.submitTrade')}
            onPress={handleSubmitTrade}
            disabled={!validation.ok || !isMyTurn}
          />
        </View>
      )}
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  tabRow: { flexDirection: 'row', gap: 8 },
  tabBtn: { flex: 1, paddingVertical: 8, borderRadius: 10, borderWidth: 1, alignItems: 'center' },
  tabText: { fontSize: 12.5, fontWeight: '900' },
  section: { gap: 10 },
  label: { fontSize: 12, fontWeight: '800', textAlign: 'right' },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 6 },
  chipText: { fontSize: 11.5, fontWeight: '700' },
  muted: { fontSize: 11.5, textAlign: 'right' },
  hint: { fontSize: 11, textAlign: 'right' },
  warn: { fontSize: 11.5, fontWeight: '800', textAlign: 'right' },
  errorText: { fontSize: 11.5, fontWeight: '700', textAlign: 'right' }
});
