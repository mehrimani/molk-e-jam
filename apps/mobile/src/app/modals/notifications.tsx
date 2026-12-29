import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { t } from '@molk/i18n';
import { mobileApi } from '@/platform/api';
import { useAppTheme } from '@/shared/theme/ThemeProvider';
import { Badge, GoldButton, ScreenState, TazhibCard } from '@/shared/ui';
import { useSessionStore } from '@/store/sessionStore';

export default function NotificationsModal() {
  const { palette } = useAppTheme();
  const queryClient = useQueryClient();
  const setUnread = useSessionStore((s) => s.setUnreadNotifications);
  const [marking, setMarking] = useState(false);

  const query = useQuery({
    queryKey: ['notifications'],
    queryFn: async () => {
      const data = await mobileApi.social.fetchNotifications(50);
      setUnread(data.unreadCount);
      return data;
    }
  });

  async function markAllRead() {
    setMarking(true);
    try {
      const res = await mobileApi.social.markAllNotificationsRead();
      setUnread(res.unreadCount);
      await queryClient.invalidateQueries({ queryKey: ['notifications'] });
    } finally {
      setMarking(false);
    }
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.obsidian }]}>
      <View style={[styles.header, { borderBottomColor: palette.cardBorder }]}>
        <Text style={[styles.title, { color: palette.goldBright }]}>{t('mobile.notifications.title')}</Text>
        <View style={styles.actions}>
          <GoldButton
            label={t('mobile.notifications.markAllRead')}
            onPress={() => void markAllRead()}
            compact
            variant="secondary"
            loading={marking}
          />
          <GoldButton label={t('mobile.common.close')} onPress={() => router.back()} compact variant="ghost" />
        </View>
      </View>

      {query.isLoading ? (
        <ScreenState mode="loading" />
      ) : query.isError || !query.data ? (
        <ScreenState mode="error" onRetry={() => void query.refetch()} />
      ) : query.data.notifications.length === 0 ? (
        <ScreenState mode="empty" message={t('mobile.notifications.empty')} />
      ) : (
        <ScrollView contentContainerStyle={styles.container}>
          {query.data.notifications.map((n) => (
            <TazhibCard key={n.id} compact accentBorder={!n.isRead}>
              <View style={styles.row}>
                <Text style={[styles.itemTitle, { color: palette.goldBright }]}>{n.title}</Text>
                {!n.isRead ? <Badge label="•" tone="accent" /> : null}
              </View>
              <Text style={[styles.body, { color: palette.textMuted }]}>{n.body}</Text>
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
  actions: { flexDirection: 'row', gap: 6 },
  container: { padding: 14, gap: 10, paddingBottom: 28 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  itemTitle: { fontSize: 13.5, fontWeight: '800' },
  body: { fontSize: 12, lineHeight: 18 }
});
