import React from 'react';
import { I18nManager, SafeAreaView, StatusBar, StyleSheet } from 'react-native';
import { MolkGameShell } from '@molk/ui';

if (!I18nManager.isRTL) {
  I18nManager.allowRTL(true);
  I18nManager.forceRTL(true);
}

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'http://10.0.2.2:5000';

export default function App() {
  return (
    <SafeAreaView style={styles.root}>
      <StatusBar barStyle="light-content" backgroundColor="#09111E" />
      <MolkGameShell assetPackBaseUrl={`${API_URL}/assets/pack`} apiBaseUrl={API_URL} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#09111E' }
});
