import React, { useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { PaymentProvider } from '@molk/contracts';
import { t, td } from '@molk/i18n';
import { mobileApi } from '@/platform/api';
import { haptics } from '@/platform/haptics';
import { getPaymentAdapter, getSupportedNativeProviders } from '@/platform/payments/paymentRegistry';
import { getStoreCurrencyForProvider } from '@/platform/payments/storeAdapter';
import {
  formatStoreOfferPrice,
  mapIapOutcomeToMessageKey,
  resolveDefaultPaymentProvider
} from '@/platform/payments/paymentFlavor';
import { MarketControlsHeader } from '@/features/market/ui/MarketControlsHeader';
import { useAppTheme } from '@/shared/theme/ThemeProvider';
import { formatFaNumber } from '@/shared/lib/persianFormat';
import { mapErrorToMessage } from '@/shared/lib/errorMapper';
import { Badge, CachedAssetImage, GoldButton, ScreenState, TazhibCard } from '@/shared/ui';
import { getLoadedManifest } from '@/platform/assetCache';
import { resolveCosmeticAssetKey, resolveHeroAssetKey } from '@/platform/assetCacheCore';

type MarketTab = 'heroes' | 'daily' | 'gems' | 'pass';

export default function ChaharsooScreen() {
  const { palette } = useAppTheme();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<MarketTab>('heroes');
  const [provider, setProvider] = useState<PaymentProvider>(() =>
    resolveDefaultPaymentProvider(process.env.EXPO_PUBLIC_PAYMENT_PROVIDER, Platform.OS)
  );
  const [busySku, setBusySku] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [guestGateHit, setGuestGateHit] = useState(false);

  const query = useQuery({
    queryKey: ['market'],
    queryFn: () => mobileApi.market.fetchMarket()
  });

  async function purchaseIap(skuId: string) {
    const data = query.data;
    if (data?.isGuest) {
      setStatusMsg(null);
      setGuestGateHit(true);
      setErrorMsg(t(mapIapOutcomeToMessageKey('guest_required')));
      router.push('/(auth)/link-account');
      return;
    }

    const adapter = getPaymentAdapter(provider);
    if (!adapter) {
      setErrorMsg(t(mapIapOutcomeToMessageKey('unavailable')));
      return;
    }

    setBusySku(skuId);
    setGuestGateHit(false);
    setStatusMsg(null);
    setErrorMsg(null);
    let reachedVerify = false;
    try {
      const available = await adapter.isAvailable();
      if (!available) {
        setErrorMsg(t(mapIapOutcomeToMessageKey('unavailable')));
        return;
      }
      const currency = getStoreCurrencyForProvider(provider);
      const initiated = await mobileApi.market.initiateIap({ skuId, provider, currency });
      const receipt = await adapter.purchase({
        skuId,
        checkoutToken: initiated.checkoutToken,
        currency,
        amount: initiated.amount
      });
      if (receipt.status === 'cancelled') {
        setErrorMsg(t(mapIapOutcomeToMessageKey('cancelled')));
        return;
      }
      if (receipt.status === 'unavailable') {
        setErrorMsg(t(mapIapOutcomeToMessageKey('unavailable')));
        return;
      }
      if (!receipt.externalReceiptId || !receipt.receiptToken) {
        setErrorMsg(t(mapIapOutcomeToMessageKey('verify_failed')));
        return;
      }
      reachedVerify = true;
      await mobileApi.market.verifyIap({
        skuId,
        provider,
        currency,
        externalReceiptId: receipt.externalReceiptId,
        receiptToken: receipt.receiptToken
      });
      void haptics.victory();
      setStatusMsg(t(mapIapOutcomeToMessageKey('success')));
      await queryClient.invalidateQueries({ queryKey: ['market'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    } catch (err) {
      void haptics.error();
      setErrorMsg(
        mapErrorToMessage(
          err,
          reachedVerify
            ? mapIapOutcomeToMessageKey('verify_failed')
            : 'market.errors.initiateIapFailed'
        )
      );
    } finally {
      setBusySku(null);
    }
  }

  async function buyDailyCosmetic(cosmeticId: string) {
    setBusySku(cosmeticId);
    setGuestGateHit(false);
    setErrorMsg(null);
    let reachedVerify = false;
    try {
      await mobileApi.market.purchaseDailyCosmetic({ itemId: cosmeticId });
      void haptics.victory();
      setStatusMsg(t(mapIapOutcomeToMessageKey('success')));
      await queryClient.invalidateQueries({ queryKey: ['market'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    } catch (err) {
      setErrorMsg(mapErrorToMessage(err, 'market.errors.purchaseDailyFailed'));
    } finally {
      setBusySku(null);
    }
  }

  if (query.isLoading) {
    return (
      <View style={[styles.center, { backgroundColor: palette.obsidian }]}>
        <ScreenState mode="loading" />
      </View>
    );
  }

  if (query.isError || !query.data) {
    return (
      <View style={[styles.center, { backgroundColor: palette.obsidian }]}>
        <ScreenState mode="error" onRetry={() => void query.refetch()} />
      </View>
    );
  }

  const data = query.data;
  const providers = getSupportedNativeProviders();
  const activeCurrency = getStoreCurrencyForProvider(provider);

  return (
    <ScrollView style={{ backgroundColor: palette.obsidian }} contentContainerStyle={styles.container}>
      <MarketControlsHeader
        isGuest={data.isGuest}
        guestGateHit={guestGateHit}
        providers={providers}
        selectedProvider={provider}
        statusMsg={statusMsg}
        errorMsg={errorMsg}
        onSelectProvider={(next) => {
          setProvider(next);
          setStatusMsg(null);
          setErrorMsg(null);
          setGuestGateHit(false);
        }}
        onLinkAccount={() => router.push('/(auth)/link-account')}
      />

      <View style={styles.tabs}>
        {(['heroes', 'daily', 'gems', 'pass'] as MarketTab[]).map((item) => (
          <GoldButton
            key={item}
            label={td(`mobile.market.tab${item[0].toUpperCase()}${item.slice(1)}`)}
            onPress={() => setTab(item)}
            variant={tab === item ? 'primary' : 'secondary'}
            compact
            style={styles.flex}
          />
        ))}
      </View>

      {tab === 'heroes'
        ? data.heroes.map((hero) => {
            const owned = data.ownedHeroIds.includes(hero.tokenId);
            const heroKey = resolveHeroAssetKey({ id: hero.tokenId, heroAssetKey: hero.heroAssetKey });
            const priceText = formatStoreOfferPrice(activeCurrency, hero.priceIrr, hero.priceUsd);
            return (
              <TazhibCard key={hero.skuId}>
                <View style={styles.row}>
                  <CachedAssetImage assetKey={heroKey} accessibilityLabel={hero.heroName} style={styles.heroThumb} />
                  <View style={styles.meta}>
                    <Text style={[styles.itemTitle, { color: palette.goldBright }]}>{hero.heroName}</Text>
                    <Text style={[styles.body, { color: palette.textMuted }]} numberOfLines={2}>{hero.powerDesc}</Text>
                  </View>
                  <Badge label={t('mobile.market.realMoneyBadge')} tone="warning" />
                </View>
                {owned ? (
                  <Badge label={t('mobile.market.owned')} tone="success" />
                ) : (
                  <GoldButton
                    label={`${priceText} • ${td(`mobile.market.providerNames.${provider}`)}`}
                    onPress={() => void purchaseIap(hero.skuId)}
                    loading={busySku === hero.skuId}
                    compact
                  />
                )}
              </TazhibCard>
            );
          })
        : null}

      {tab === 'daily'
        ? data.dailyCosmetics.map((item) => (
            <TazhibCard key={item.cosmeticId} compact>
              <View style={styles.row}>
                <CachedAssetImage
                  assetKey={resolveCosmeticAssetKey(item, getLoadedManifest())}
                  accessibilityLabel={item.nameFa}
                  style={styles.offerThumb}
                />
                <View style={styles.meta}>
                  <Text style={[styles.itemTitle, { color: palette.textLight }]}>{item.nameFa}</Text>
                  <Text style={[styles.sub, { color: palette.textMuted }]} numberOfLines={1}>{item.categoryFa}</Text>
                </View>
                {item.owned ? (
                  <Badge label={t('mobile.market.owned')} tone="success" />
                ) : (
                  <GoldButton
                    label={formatFaNumber(item.price)}
                    onPress={() => void buyDailyCosmetic(item.cosmeticId)}
                    loading={busySku === item.cosmeticId}
                    compact
                  />
                )}
              </View>
            </TazhibCard>
          ))
        : null}

      {tab === 'gems'
        ? data.gemPacks.map((pack) => (
            <TazhibCard key={pack.skuId} compact>
              <View style={styles.row}>
                <CachedAssetImage assetKey="card_back_chest" accessibilityLabel={pack.titleFa} style={styles.offerThumb} />
                <View style={styles.meta}>
                  <Text style={[styles.itemTitle, { color: palette.accent }]}>{pack.titleFa}</Text>
                  <Text style={[styles.sub, { color: palette.textMuted }]}>{pack.subtitleFa}</Text>
                </View>
                <GoldButton
                  label={formatStoreOfferPrice(activeCurrency, pack.priceIrr, pack.priceUsd)}
                  onPress={() => void purchaseIap(pack.skuId)}
                  loading={busySku === pack.skuId}
                  compact
                />
              </View>
            </TazhibCard>
          ))
        : null}

      {tab === 'pass' ? (
        <TazhibCard accentBorder>
          <CachedAssetImage assetKey="board_center" accessibilityLabel={data.royalPass.titleFa} style={styles.passBanner} />
          <Text style={[styles.itemTitle, { color: palette.goldBright }]}>{data.royalPass.titleFa}</Text>
          <Text style={[styles.body, { color: palette.textMuted }]}>{data.royalPass.subtitleFa}</Text>
          {data.royalPass.owned ? (
            <Badge label={t('mobile.market.owned')} tone="success" />
          ) : (
            <GoldButton
              label={formatStoreOfferPrice(activeCurrency, data.royalPass.priceIrr, data.royalPass.priceUsd)}
              onPress={() => void purchaseIap(data.royalPass.skuId)}
              loading={busySku === data.royalPass.skuId}
            />
          )}
        </TazhibCard>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  container: { padding: 14, gap: 10, paddingBottom: 28 },
  tabs: { flexDirection: 'row', gap: 6 },
  flex: { flex: 1 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  meta: { flex: 1, gap: 2 },
  itemTitle: { fontSize: 14, fontWeight: '900' },
  heroThumb: { width: 52, height: 52, borderRadius: 12, borderWidth: 1.5 },
  offerThumb: { width: 42, height: 42, borderRadius: 10, borderWidth: 1 },
  passBanner: { width: '100%', height: 108, borderRadius: 12, borderWidth: 1 },
  body: { fontSize: 12, lineHeight: 18 },
  sub: { fontSize: 11 }
});
