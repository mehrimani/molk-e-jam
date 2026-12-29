import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { t } from '@molk/i18n';
import { mobileApi } from '@/platform/api';
import { haptics } from '@/platform/haptics';
import { useAppTheme } from '@/shared/theme/ThemeProvider';
import { mapErrorToMessage } from '@/shared/lib/errorMapper';
import { Badge, GoldButton, TazhibCard } from '@/shared/ui';
import { useSessionStore } from '@/store/sessionStore';

export default function LinkAccountScreen() {
  const { palette } = useAppTheme();
  const profile = useSessionStore((s) => s.profile);
  const setProfile = useSessionStore((s) => s.setProfile);

  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleRequestOtp() {
    setLoading(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      await mobileApi.auth.requestOtp(phone.trim());
      setOtpSent(true);
      setNotice(t('mobile.linkAccount.otpSent'));
      void haptics.light();
    } catch (err) {
      setErrorMsg(mapErrorToMessage(err, 'auth.errors.requestOtp'));
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp() {
    setLoading(true);
    setErrorMsg(null);
    try {
      const updated = await mobileApi.auth.verifyOtp(phone.trim(), otp.trim());
      setProfile(updated);
      setNotice(t('mobile.linkAccount.success'));
      void haptics.victory();
      router.back();
    } catch (err) {
      void haptics.error();
      setErrorMsg(mapErrorToMessage(err, 'auth.errors.verifyOtpFallback'));
    } finally {
      setLoading(false);
    }
  }

  async function handleOAuthLink(provider: 'google' | 'apple') {
    setLoading(true);
    setErrorMsg(null);
    try {
      const updated = await mobileApi.auth.linkOAuth(provider, `${provider}-mobile-token`);
      setProfile(updated);
      void haptics.victory();
      router.back();
    } catch (err) {
      void haptics.error();
      setErrorMsg(mapErrorToMessage(err, 'auth.errors.linkOAuth'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.obsidian }]}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.header}>
          <Text style={[styles.title, { color: palette.goldBright }]}>{t('mobile.linkAccount.title')}</Text>
          <GoldButton label={t('mobile.common.close')} onPress={() => router.back()} compact variant="ghost" />
        </View>

        <Text style={[styles.subtitle, { color: palette.textMuted }]}>
          {t('mobile.linkAccount.subtitle')}
        </Text>

        {profile && !profile.isGuest ? (
          <Badge label={t('mobile.linkAccount.linkedBadge')} tone="success" />
        ) : null}

        <TazhibCard>
          <Text style={[styles.label, { color: palette.textLight }]}>{t('mobile.linkAccount.phoneLabel')}</Text>
          <TextInput
            value={phone}
            onChangeText={setPhone}
            placeholder={t('mobile.linkAccount.phonePlaceholder')}
            placeholderTextColor={palette.textMuted}
            keyboardType="phone-pad"
            style={[styles.input, { borderColor: palette.cardBorder, color: palette.textLight, backgroundColor: palette.lapisCard }]}
          />
          <GoldButton
            label={t('mobile.linkAccount.sendOtp')}
            onPress={() => void handleRequestOtp()}
            loading={loading && !otpSent}
            disabled={!phone.trim()}
            variant="secondary"
          />

          {otpSent ? (
            <>
              <Text style={[styles.label, { color: palette.textLight }]}>{t('mobile.linkAccount.otpLabel')}</Text>
              <TextInput
                value={otp}
                onChangeText={setOtp}
                placeholder={t('mobile.linkAccount.otpPlaceholder')}
                placeholderTextColor={palette.textMuted}
                keyboardType="number-pad"
                style={[styles.input, { borderColor: palette.cardBorder, color: palette.textLight, backgroundColor: palette.lapisCard }]}
              />
              <GoldButton
                label={t('mobile.linkAccount.verifyOtp')}
                onPress={() => void handleVerifyOtp()}
                loading={loading}
                disabled={otp.trim().length < 4}
              />
            </>
          ) : null}
        </TazhibCard>

        <TazhibCard>
          <Text style={[styles.label, { color: palette.textLight }]}>{t('mobile.linkAccount.oauthTitle')}</Text>
          <GoldButton
            label={t('mobile.linkAccount.googleBtn')}
            onPress={() => void handleOAuthLink('google')}
            variant="secondary"
            disabled={loading}
          />
          <GoldButton
            label={t('mobile.linkAccount.appleBtn')}
            onPress={() => void handleOAuthLink('apple')}
            variant="secondary"
            disabled={loading}
          />
        </TazhibCard>

        {notice ? <Text style={[styles.notice, { color: palette.success }]}>{notice}</Text> : null}
        {errorMsg ? <Text style={[styles.notice, { color: palette.crimsonBright }]}>{errorMsg}</Text> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: { padding: 16, gap: 14 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 19, fontWeight: '900' },
  subtitle: { fontSize: 12.5, lineHeight: 19 },
  label: { fontSize: 12.5, fontWeight: '800' },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14
  },
  notice: { fontSize: 12.5, fontWeight: '700', textAlign: 'center' }
});
