import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { t } from '@molk/i18n';
import { useAppTheme } from '../theme/ThemeProvider';
import { GoldButton } from './GoldButton';

export interface ScreenStateProps {
  mode: 'loading' | 'error' | 'empty';
  message?: string;
  onRetry?: () => void;
}

export function ScreenState({ mode, message, onRetry }: ScreenStateProps) {
  const { palette, fontFamily } = useAppTheme();

  return (
    <View style={styles.container}>
      {mode === 'loading' ? (
        <ActivityIndicator size="large" color={palette.goldBright} />
      ) : null}
      <Text
        style={[
          styles.text,
          {
            color: mode === 'error' ? palette.crimsonBright : palette.textMuted,
            fontFamily: fontFamily('700')
          }
        ]}
      >
        {message ??
          (mode === 'loading'
            ? t('mobile.common.loading')
            : mode === 'empty'
              ? t('mobile.common.empty')
              : t('errors.requestFailed'))}
      </Text>
      {mode === 'error' && onRetry ? (
        <GoldButton label={t('mobile.common.retry')} onPress={onRetry} compact variant="secondary" />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12
  },
  text: {
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center'
  }
});
