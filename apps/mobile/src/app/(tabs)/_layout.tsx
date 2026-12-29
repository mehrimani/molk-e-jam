import React from 'react';
import { Tabs } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { t } from '@molk/i18n';
import { useAppTheme } from '@/shared/theme/ThemeProvider';
import { MobileHeader } from '@/features/dashboard/ui/MobileHeader';

export default function TabsLayout() {
  const { palette, fontFamily } = useAppTheme();

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.lapisDeep }]} edges={['top']}>
      <MobileHeader />
      <View style={styles.content}>
        <Tabs
          screenOptions={{
            headerShown: false,
            tabBarActiveTintColor: palette.goldBright,
            tabBarInactiveTintColor: palette.textMuted,
            tabBarStyle: {
              backgroundColor: palette.lapisDeep,
              borderTopColor: palette.cardBorder,
              height: 60,
              paddingBottom: 6,
              paddingTop: 6
            },
            tabBarLabelStyle: [styles.tabLabel, { fontFamily: fontFamily('800') }]
          }}
        >
          <Tabs.Screen name="index" options={{ title: t('mobile.tabs.commandHall') }} />
          <Tabs.Screen name="campaign" options={{ title: t('mobile.tabs.campaign') }} />
          <Tabs.Screen name="treasury" options={{ title: t('mobile.tabs.treasury') }} />
          <Tabs.Screen name="leaderboard" options={{ title: t('mobile.tabs.leaderboard') }} />
          <Tabs.Screen name="chaharsoo" options={{ title: t('mobile.tabs.chaharsoo') }} />
        </Tabs>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1
  },
  content: {
    flex: 1
  },
  tabLabel: {
    fontSize: 11.5,
    fontWeight: '800'
  }
});
