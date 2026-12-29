import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { PaymentProvider } from '@molk/contracts';
import { t, td } from '@molk/i18n';
import { useAppTheme } from '@/shared/theme/ThemeProvider';
import { GoldButton, TazhibCard } from '@/shared/ui';

export interface MarketControlsHeaderProps {
  isGuest: boolean;
  guestGateHit: boolean;
  providers: PaymentProvider[];
  selectedProvider: PaymentProvider;
  statusMsg: string | null;
  errorMsg: string | null;
  onSelectProvider: (provider: PaymentProvider) => void;
  onLinkAccount: () => void;
}

export function MarketControlsHeader({
  isGuest,
  guestGateHit,
  providers,
  selectedProvider,
  statusMsg,
  errorMsg,
  onSelectProvider,
  onLinkAccount
}: MarketControlsHeaderProps) {
  const { palette } = useAppTheme();

  return (
    <View style={styles.wrapper}>
      <Text style={[styles.title, { color: palette.goldBright }]}>{t('mobile.market.title')}</Text>

      {isGuest ? (
        <TazhibCard accentBorder>
          <Text style={[styles.body, { color: palette.warning }]}>
            {t(guestGateHit ? 'mobile.market.guestRequired' : 'mobile.market.guestWarning')}
          </Text>
          <GoldButton label={t('mobile.market.linkNow')} onPress={onLinkAccount} compact />
        </TazhibCard>
      ) : null}

      <View style={styles.providerRow}>
        {providers.map((p) => (
          <GoldButton
            key={p}
            label={td(`mobile.market.providerNames.${p}`, undefined, p)}
            onPress={() => onSelectProvider(p)}
            variant={selectedProvider === p ? 'accent' : 'ghost'}
            compact
          />
        ))}
      </View>

      {statusMsg ? <Text style={[styles.body, { color: palette.success }]}>{statusMsg}</Text> : null}
      {errorMsg ? (
        <View style={styles.errorBox}>
          <Text style={[styles.body, { color: palette.crimsonBright }]}>{errorMsg}</Text>
          {guestGateHit && isGuest ? (
            <GoldButton label={t('mobile.market.linkNow')} onPress={onLinkAccount} variant="secondary" compact />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: 10 },
  title: { fontSize: 18, fontWeight: '900' },
  providerRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  errorBox: { gap: 6 },
  body: { fontSize: 12, lineHeight: 18 }
});
