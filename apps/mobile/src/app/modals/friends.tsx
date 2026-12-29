import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { t } from '@molk/i18n';
import { mobileApi } from '@/platform/api';
import { haptics } from '@/platform/haptics';
import { useAppTheme } from '@/shared/theme/ThemeProvider';
import { mapErrorToMessage } from '@/shared/lib/errorMapper';
import { Badge, GoldButton, ScreenState, TazhibCard } from '@/shared/ui';

export default function FriendsModal() {
  const { palette } = useAppTheme();
  const queryClient = useQueryClient();
  const [tagInput, setTagInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['friends'],
    queryFn: () => mobileApi.social.fetchFriends()
  });

  async function sendRequest() {
    if (!tagInput.trim()) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await mobileApi.social.requestFriendByTag(tagInput.trim());
      setTagInput('');
      void haptics.light();
      await queryClient.invalidateQueries({ queryKey: ['friends'] });
    } catch (err) {
      setErrorMsg(mapErrorToMessage(err, 'social.errors.requestFriend'));
    } finally {
      setBusy(false);
    }
  }

  async function accept(friendshipId: string) {
    setBusy(true);
    setErrorMsg(null);
    try {
      await mobileApi.social.acceptFriendRequest(friendshipId);
      void haptics.victory();
      await queryClient.invalidateQueries({ queryKey: ['friends'] });
    } catch (err) {
      setErrorMsg(mapErrorToMessage(err, 'social.errors.acceptFriend'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.obsidian }]}>
      <View style={[styles.header, { borderBottomColor: palette.cardBorder }]}>
        <Text style={[styles.title, { color: palette.goldBright }]}>{t('mobile.friends.title')}</Text>
        <GoldButton label={t('mobile.common.close')} onPress={() => router.back()} compact variant="ghost" />
      </View>

      {query.isLoading ? (
        <ScreenState mode="loading" />
      ) : query.isError || !query.data ? (
        <ScreenState mode="error" onRetry={() => void query.refetch()} />
      ) : (
        <ScrollView contentContainerStyle={styles.container}>
          <Badge
            label={t('mobile.friends.myTag', { tag: query.data.myPlayerTag })}
            tone="gold"
          />

          <View style={styles.addRow}>
            <TextInput
              value={tagInput}
              onChangeText={setTagInput}
              placeholder={t('mobile.friends.addPlaceholder')}
              placeholderTextColor={palette.textMuted}
              style={[
                styles.input,
                { backgroundColor: palette.lapisCard, borderColor: palette.cardBorder, color: palette.textLight }
              ]}
            />
            <GoldButton
              label={t('mobile.friends.sendRequest')}
              onPress={() => void sendRequest()}
              compact
              loading={busy}
            />
          </View>

          {errorMsg ? <Text style={[styles.errorText, { color: palette.crimsonBright }]}>{errorMsg}</Text> : null}

          {query.data.incomingRequests.map((req) => (
            <TazhibCard key={req.friendshipId} compact>
              <View style={styles.row}>
                <Text style={[styles.name, { color: palette.textLight }]}>
                  {req.displayName} ({req.playerTag})
                </Text>
                <GoldButton
                  label={t('mobile.friends.accept')}
                  onPress={() => void accept(req.friendshipId)}
                  compact
                />
              </View>
            </TazhibCard>
          ))}

          {query.data.friends.map((f) => (
            <TazhibCard key={f.userId} compact>
              <View style={styles.row}>
                <View style={styles.meta}>
                  <Text style={[styles.name, { color: palette.goldBright }]}>{f.displayName}</Text>
                  <Text style={[styles.sub, { color: palette.textMuted }]}>{f.playerTag}</Text>
                </View>
                <Badge
                  tone={f.presenceStatus === 'in_match' ? 'warning' : f.presenceStatus === 'online' ? 'success' : 'neutral'}
                  label={
                    f.presenceStatus === 'in_match'
                      ? t('mobile.friends.statusInMatch')
                      : f.presenceStatus === 'online'
                        ? t('mobile.friends.statusOnline')
                        : t('mobile.friends.statusOffline')
                  }
                />
                {f.activeRoomCode ? (
                  <GoldButton
                    label={t('mobile.friends.spectate')}
                    onPress={() => {
                      router.back();
                      router.push(`/match/${f.activeRoomCode}?spectate=1`);
                    }}
                    compact
                    variant="accent"
                  />
                ) : null}
              </View>
            </TazhibCard>
          ))}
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
  container: { padding: 14, gap: 10, paddingBottom: 28 },
  addRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  input: { flex: 1, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, fontSize: 13 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, justifyContent: 'space-between' },
  meta: { flex: 1 },
  name: { fontSize: 13, fontWeight: '800' },
  sub: { fontSize: 11 },
  errorText: { fontSize: 12, fontWeight: '700', textAlign: 'center' }
});
