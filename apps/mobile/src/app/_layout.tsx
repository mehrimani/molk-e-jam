import React, { useEffect } from 'react';
import { AppState, I18nManager, StyleSheet } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider, useAppTheme } from '@/shared/theme/ThemeProvider';
import { useSessionStore } from '@/store/sessionStore';
import { usePresenceConnection } from '@/features/league/hooks/usePresenceConnection';
import { useAuthBootstrap } from '@/features/auth/hooks/useAuthBootstrap';

if (!I18nManager.isRTL) {
  I18nManager.allowRTL(true);
  I18nManager.forceRTL(true);
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 15_000
    }
  }
});

function RootNavigator() {
  const { palette, setThemeId } = useAppTheme();
  const activeThemeId = useSessionStore((s) => s.activeThemeId);

  useAuthBootstrap();
  const { reconnectIfNeeded } = usePresenceConnection();

  useEffect(() => {
    setThemeId(activeThemeId);
  }, [activeThemeId, setThemeId]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void reconnectIfNeeded();
      }
    });
    return () => sub.remove();
  }, [reconnectIfNeeded]);

  return (
    <>
      <StatusBar style="light" backgroundColor={palette.obsidian} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: palette.obsidian }
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="(auth)/onboarding" options={{ gestureEnabled: false }} />
        <Stack.Screen name="(auth)/link-account" options={{ presentation: 'modal' }} />
        <Stack.Screen name="match/[roomCode]" options={{ animation: 'fade' }} />
        <Stack.Screen name="modals/season-pass" options={{ presentation: 'modal' }} />
        <Stack.Screen name="modals/achievements" options={{ presentation: 'modal' }} />
        <Stack.Screen name="modals/rajaz-browser" options={{ presentation: 'modal' }} />
        <Stack.Screen name="modals/friends" options={{ presentation: 'modal' }} />
        <Stack.Screen name="modals/notifications" options={{ presentation: 'modal' }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <ThemeProvider>
            <RootNavigator />
          </ThemeProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1
  }
});
