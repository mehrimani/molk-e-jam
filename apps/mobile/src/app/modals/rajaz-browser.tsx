import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { MaxPinnedRajazVerses } from '@molk/contracts';
import { t } from '@molk/i18n';
import { mobileApi } from '@/platform/api';
import { haptics } from '@/platform/haptics';
import { useAppTheme } from '@/shared/theme/ThemeProvider';
import { formatFaNumber } from '@/shared/lib/persianFormat';
import { mapErrorToMessage } from '@/shared/lib/errorMapper';
import { Badge, GoldButton, ScreenState, TazhibCard } from '@/shared/ui';
import { filterRajazVerses } from '@/features/rajaz/lib/rajazSearch';

export default function RajazBrowserModal() {
  const { palette } = useAppTheme();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [pinned, setPinned] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['rajaz-catalog'],
    queryFn: () => mobileApi.rajaz.fetchCatalog()
  });

  useEffect(() => {
    if (query.data) setPinned(query.data.pinnedVerseIds);
  }, [query.data]);

  function togglePin(verseId: string) {
    setPinned((prev) => {
      if (prev.includes(verseId)) return prev.filter((id) => id !== verseId);
      if (prev.length >= MaxPinnedRajazVerses) return prev;
      return [...prev, verseId];
    });
  }

  async function savePins() {
    setSaving(true);
    setNotice(null);
    setErrorMsg(null);
    try {
      await mobileApi.rajaz.updatePins(pinned);
      void haptics.victory();
      setNotice(t('mobile.rajaz.saved'));
      await queryClient.invalidateQueries({ queryKey: ['rajaz-catalog'] });
    } catch (err) {
      setErrorMsg(mapErrorToMessage(err, 'rajaz.errors.savePinsFailed'));
    } finally {
      setSaving(false);
    }
  }

  const verses = filterRajazVerses(query.data?.verses ?? [], search);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.obsidian }]}>
      <View style={[styles.header, { borderBottomColor: palette.cardBorder }]}>
        <Text style={[styles.title, { color: palette.goldBright }]}>{t('mobile.rajaz.title')}</Text>
        <GoldButton label={t('mobile.common.close')} onPress={() => router.back()} compact variant="ghost" />
      </View>

      <View style={styles.controls}>
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder={t('mobile.rajaz.searchPlaceholder')}
          placeholderTextColor={palette.textMuted}
          style={[
            styles.input,
            { backgroundColor: palette.lapisCard, borderColor: palette.cardBorder, color: palette.textLight }
          ]}
        />
        <View style={styles.pinBar}>
          <Badge
            label={t('mobile.rajaz.pinnedCount', {
              count: formatFaNumber(pinned.length),
              max: formatFaNumber(MaxPinnedRajazVerses)
            })}
            tone="accent"
          />
          <GoldButton
            label={t('mobile.rajaz.savePins')}
            onPress={() => void savePins()}
            compact
            loading={saving}
          />
        </View>
        {notice ? <Text style={[styles.msg, { color: palette.success }]}>{notice}</Text> : null}
        {errorMsg ? <Text style={[styles.msg, { color: palette.crimsonBright }]}>{errorMsg}</Text> : null}
      </View>

      {query.isLoading ? (
        <ScreenState mode="loading" />
      ) : query.isError ? (
        <ScreenState mode="error" onRetry={() => void query.refetch()} />
      ) : (
        <ScrollView contentContainerStyle={styles.container}>
          {verses.map((v) => {
            const isPinned = pinned.includes(v.id);
            return (
              <TazhibCard key={v.id} compact accentBorder={isPinned}>
                <Text style={[styles.verse, { color: palette.textLight }]}>{v.fullText}</Text>
                <View style={styles.row}>
                  <Text style={[styles.meta, { color: palette.goldBright }]}>{v.heroFa}</Text>
                  <GoldButton
                    label={isPinned ? t('mobile.common.unpin') : t('mobile.common.pin')}
                    onPress={() => togglePin(v.id)}
                    compact
                    variant={isPinned ? 'accent' : 'secondary'}
                  />
                </View>
              </TazhibCard>
            );
          })}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 14,
    borderBottomWidth: 1
  },
  title: { fontSize: 17, fontWeight: '900' },
  controls: { padding: 14, gap: 8 },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, fontSize: 13 },
  pinBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  msg: { fontSize: 12, fontWeight: '700', textAlign: 'center' },
  container: { paddingHorizontal: 14, gap: 10, paddingBottom: 28 },
  verse: { fontSize: 13, lineHeight: 20, fontWeight: '700' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  meta: { fontSize: 11.5, fontWeight: '800' }
});
