import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { TreasuryItemDto } from '@molk/contracts';
import { t } from '@molk/i18n';
import { mobileApi } from '@/platform/api';
import { haptics } from '@/platform/haptics';
import { useAppTheme } from '@/shared/theme/ThemeProvider';
import { formatFaNumber } from '@/shared/lib/persianFormat';
import { mapErrorToMessage } from '@/shared/lib/errorMapper';
import { Badge, GoldButton, ScreenState, TazhibCard } from '@/shared/ui';
import { useSessionStore } from '@/store/sessionStore';

export default function TreasuryScreen() {
  const { palette, themeId, setThemeId } = useAppTheme();
  const setSessionTheme = useSessionStore((s) => s.setThemeId);
  const queryClient = useQueryClient();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['treasury'],
    queryFn: () => mobileApi.treasury.fetchTreasury()
  });

  async function equipItem(item: TreasuryItemDto) {
    setBusyId(item.id);
    setErrorMsg(null);
    try {
      const req =
        item.category === 'board_theme'
          ? { equippedThemeId: item.id }
          : item.category === 'dice_skin'
            ? { equippedDiceId: item.id }
            : item.category === 'avatar_frame'
              ? { equippedFrameId: item.id }
              : undefined;

      if (!req) return;
      await mobileApi.treasury.updateLoadout(req);
      if (item.themeVariant === 'lapis' || item.themeVariant === 'atash') {
        setThemeId(item.themeVariant);
        setSessionTheme(item.themeVariant);
      }
      void haptics.light();
      await queryClient.invalidateQueries({ queryKey: ['treasury'] });
    } catch (err) {
      setErrorMsg(mapErrorToMessage(err, 'treasury.errors.saveLoadoutFailed'));
    } finally {
      setBusyId(null);
    }
  }

  function previewTheme(variant: 'lapis' | 'atash') {
    setThemeId(variant);
    setSessionTheme(variant);
    void haptics.light();
  }

  if (query.isLoading) {
    return (
      <View style={[styles.center, { backgroundColor: palette.obsidian }]}>
        <ScreenState mode="loading" />
      </View>
    );
  }

  if (query.isError || !query.data) {
    return (
      <View style={[styles.center, { backgroundColor: palette.obsidian }]}>
        <ScreenState mode="error" onRetry={() => void query.refetch()} />
      </View>
    );
  }

  const data = query.data;

  return (
    <ScrollView style={{ backgroundColor: palette.obsidian }} contentContainerStyle={styles.container}>
      <TazhibCard accentBorder>
        <View style={styles.row}>
          <Text style={[styles.title, { color: palette.goldBright }]}>{t('mobile.treasury.title')}</Text>
          <Badge
            label={t('mobile.treasury.count', {
              owned: formatFaNumber(data.ownedCount),
              total: formatFaNumber(data.totalCount)
            })}
            tone="gold"
          />
        </View>
        <Text style={[styles.label, { color: palette.textMuted }]}>{t('mobile.treasury.themeSection')}</Text>
        <View style={styles.row}>
          <GoldButton
            label={t('mobile.treasury.themeLapis')}
            onPress={() => previewTheme('lapis')}
            variant={themeId === 'lapis' ? 'accent' : 'secondary'}
            compact
            style={styles.flex}
          />
          <GoldButton
            label={t('mobile.treasury.themeAtash')}
            onPress={() => previewTheme('atash')}
            variant={themeId === 'atash' ? 'danger' : 'secondary'}
            compact
            style={styles.flex}
          />
        </View>
      </TazhibCard>

      {errorMsg ? <Text style={[styles.errorText, { color: palette.crimsonBright }]}>{errorMsg}</Text> : null}

      <Text style={[styles.sectionTitle, { color: palette.textLight }]}>
        {t('mobile.treasury.allItems')}
      </Text>

      <View style={styles.grid}>
        {data.items.map((item) => (
          <View
            key={item.id}
            style={[
              styles.card,
              {
                backgroundColor: palette.lapisPanel,
                borderColor: item.equipped ? palette.accent : item.owned ? palette.cardBorder : palette.lapisCard
              }
            ]}
          >
            <Text style={[styles.itemName, { color: palette.goldBright }]} numberOfLines={1}>
              {item.nameFa}
            </Text>
            <Text style={[styles.itemCat, { color: palette.textMuted }]} numberOfLines={1}>
              {item.categoryFa}
            </Text>
            {item.equipped ? (
              <Badge label={t('mobile.common.equipped')} tone="accent" />
            ) : item.owned ? (
              <GoldButton
                label={t('mobile.common.equip')}
                onPress={() => void equipItem(item)}
                compact
                loading={busyId === item.id}
              />
            ) : (
              <Badge label={t('mobile.common.locked')} tone="neutral" />
            )}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  container: { padding: 14, gap: 12, paddingBottom: 28 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  title: { fontSize: 18, fontWeight: '900' },
  label: { fontSize: 12, fontWeight: '700' },
  sectionTitle: { fontSize: 14, fontWeight: '900' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between' },
  card: { width: '48%', borderWidth: 1, borderRadius: 12, padding: 10, gap: 6 },
  itemName: { fontSize: 12.5, fontWeight: '900' },
  itemCat: { fontSize: 10.5, fontWeight: '600' },
  errorText: { fontSize: 12, fontWeight: '700', textAlign: 'center' }
});
