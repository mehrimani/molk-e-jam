import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { t } from '@molk/i18n';
import { useAppTheme } from '@/shared/theme/ThemeProvider';
import { formatFaBalance, formatFaNumber } from '@/shared/lib/persianFormat';
import { useSessionStore } from '@/store/sessionStore';

export function MobileHeader() {
  const { palette } = useAppTheme();
  const profile = useSessionStore((s) => s.profile);
  const wallet = useSessionStore((s) => s.wallet);
  const unread = useSessionStore((s) => s.unreadNotifications);

  const gold = wallet?.treasuryGold ?? profile?.treasuryGold ?? 0;
  const gems = wallet?.farrahGems ?? profile?.farrahGems ?? 0;

  return (
    <View
      style={[
        styles.bar,
        { backgroundColor: palette.lapisDeep, borderBottomColor: palette.cardBorder }
      ]}
    >
      <View style={styles.balances}>
        <View style={[styles.chip, { backgroundColor: palette.lapisCard, borderColor: palette.goldDim }]}>
          <Text style={[styles.chipLabel, { color: palette.goldBright }]}>
            {t('mobile.header.goldLabel')}
          </Text>
          <Text style={[styles.chipValue, { color: palette.textLight }]}>
            {formatFaBalance(gold)}
          </Text>
        </View>
        <View style={[styles.chip, { backgroundColor: palette.lapisCard, borderColor: palette.cardBorderStrong }]}>
          <Text style={[styles.chipLabel, { color: palette.accent }]}>
            {t('mobile.header.gemsLabel')}
          </Text>
          <Text style={[styles.chipValue, { color: palette.textLight }]}>
            {formatFaBalance(gems)}
          </Text>
        </View>
      </View>

      <View style={styles.actions}>
        <Pressable
          onPress={() => router.push('/modals/notifications')}
          style={[styles.iconBtn, { backgroundColor: palette.lapisCard, borderColor: palette.cardBorder }]}
        >
          <Text style={[styles.iconText, { color: palette.goldBright }]}>
            {unread > 0 ? formatFaNumber(unread) : '•'}
          </Text>
        </Pressable>

        <Pressable
          onPress={() => router.push('/(auth)/link-account')}
          style={[
            styles.avatarBtn,
            {
              backgroundColor: palette.lapisCard,
              borderColor: profile?.isGuest ? palette.warning : palette.accent
            }
          ]}
        >
          <Text style={[styles.avatarText, { color: palette.textLight }]}>
            {profile?.isGuest ? t('mobile.header.guestBadge') : (profile?.displayName ?? '').slice(0, 2)}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 8
  },
  balances: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5
  },
  chipLabel: {
    fontSize: 10.5,
    fontWeight: '800'
  },
  chipValue: {
    fontSize: 12,
    fontWeight: '900'
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center'
  },
  iconText: {
    fontSize: 12,
    fontWeight: '900'
  },
  avatarBtn: {
    height: 34,
    minWidth: 34,
    paddingHorizontal: 9,
    borderRadius: 17,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center'
  },
  avatarText: {
    fontSize: 11,
    fontWeight: '800'
  }
});
