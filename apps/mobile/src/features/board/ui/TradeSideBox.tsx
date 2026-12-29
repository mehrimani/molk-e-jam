import React from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { TileDef } from '@molk/game-data';
import { t } from '@molk/i18n';
import { useAppTheme } from '@/shared/theme/ThemeProvider';
import { formatFaNumber } from '@/shared/lib/persianFormat';

export interface TradeSideBoxProps {
  title: string;
  deedsLabel: string;
  amountText: string;
  onChangeAmount: (next: string) => void;
  deeds: TileDef[];
  selectedTileIds: number[];
  onToggleTile: (tileId: number) => void;
  accentTone: 'gold' | 'accent';
}

export function TradeSideBox({
  title,
  deedsLabel,
  amountText,
  onChangeAmount,
  deeds,
  selectedTileIds,
  onToggleTile,
  accentTone
}: TradeSideBoxProps) {
  const { palette } = useAppTheme();
  const titleColor = accentTone === 'gold' ? palette.goldBright : palette.accent;
  const activeBg = accentTone === 'gold' ? palette.goldDim : palette.accentFaint;
  const activeBorder = accentTone === 'gold' ? palette.goldBright : palette.accent;

  return (
    <View style={[styles.box, { backgroundColor: palette.lapisCard, borderColor: palette.cardBorder }]}>
      <Text style={[styles.boxTitle, { color: titleColor }]}>{title}</Text>
      <TextInput
        value={amountText}
        onChangeText={onChangeAmount}
        keyboardType="number-pad"
        placeholder={t('mobile.tradePact.goldAmountPlaceholder')}
        placeholderTextColor={palette.textMuted}
        style={[
          styles.input,
          { color: palette.textLight, borderColor: palette.cardBorder, backgroundColor: palette.obsidian }
        ]}
      />
      <Text style={[styles.subLabel, { color: palette.textMuted }]}>{deedsLabel}</Text>
      {deeds.length === 0 ? (
        <Text style={[styles.muted, { color: palette.textMuted }]}>
          {t('mobile.tradePact.noEligibleDeeds')}
        </Text>
      ) : (
        <View style={styles.chipWrap}>
          {deeds.map((tile) => {
            const checked = selectedTileIds.includes(tile.id);
            return (
              <Pressable
                key={tile.id}
                onPress={() => onToggleTile(tile.id)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: checked ? activeBg : palette.obsidian,
                    borderColor: checked ? activeBorder : palette.cardBorder
                  }
                ]}
              >
                <Text style={[styles.chipText, { color: checked ? titleColor : palette.textLight }]}>
                  {tile.name} ({formatFaNumber(tile.price ?? 0)})
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderRadius: 12, padding: 10, gap: 8 },
  boxTitle: { fontSize: 12.5, fontWeight: '900', textAlign: 'right' },
  subLabel: { fontSize: 11, fontWeight: '700', textAlign: 'right' },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 13,
    textAlign: 'right'
  },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 6 },
  chipText: { fontSize: 11.5, fontWeight: '700' },
  muted: { fontSize: 11.5, textAlign: 'right' }
});
