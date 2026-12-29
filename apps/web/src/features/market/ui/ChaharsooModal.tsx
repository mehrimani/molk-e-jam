import React, { useEffect, useState } from 'react';
import type {
  MarketDailyCosmeticDto,
  MarketOverviewDto,
  PaymentCurrency,
  PaymentProvider,
  PlayerProfile,
  WalletSnapshot
} from '@molk/contracts';
import { t } from '@molk/i18n';
import { toFa } from '@molk/theme';
import { formatFaBalance } from '../../../shared/lib/persianFormat';
import { initiateIap, MarketApiError, purchaseDailyCosmetic, verifyIap } from '../api/marketClient';
import { getProviderLabel } from './chaharsooHelpers';
import { DailyShowcaseTab } from './DailyShowcaseTab';
import { GemPacksTab } from './GemPacksTab';
import { HeroShopTab } from './HeroShopTab';

interface ChaharsooModalProps {
  visible: boolean;
  data: MarketOverviewDto | null;
  profile: PlayerProfile | null;
  wallet: WalletSnapshot | null;
  assetUrls: Record<string, string>;
  onClose: () => void;
  onRequestLinkAccount: () => void;
  onPurchased: () => Promise<void>;
}

type ChaharsooTab = 'heroes' | 'daily' | 'gems';

export const ChaharsooModal: React.FC<ChaharsooModalProps> = ({
  visible,
  data,
  profile,
  wallet,
  assetUrls,
  onClose,
  onRequestLinkAccount,
  onPurchased
}) => {
  const [tab, setTab] = useState<ChaharsooTab>('heroes');
  const [provider, setProvider] = useState<PaymentProvider>('zarinpal');
  const [busySku, setBusySku] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (!visible) return;
    setElapsedSec(0);
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [visible, data?.serverNowUtc]);

  if (!visible) return null;

  const isGuest = profile?.isGuest ?? data?.isGuest ?? true;
  const currency: PaymentCurrency =
    provider === 'google_play' || provider === 'apple_storekit' ? 'USD' : 'IRR';
  const remainingDailySec = Math.max(0, (data?.secondsUntilDailyReset ?? 0) - elapsedSec);

  const handleRealMoneyCheckout = async (skuId: string, titleFa: string) => {
    if (busySku) return;
    setErrorMessage(null);
    setStatusMessage(null);

    if (isGuest) {
      setErrorMessage(t('market.checkout.guestRequired'));
      return;
    }

    setBusySku(skuId);
    try {
      const initiated = await initiateIap({ skuId, provider, currency });
      const receiptId = `rcpt-${initiated.checkoutToken}`;
      const verified = await verifyIap({
        skuId,
        provider,
        currency,
        externalReceiptId: receiptId,
        receiptToken: initiated.checkoutToken
      });
      await onPurchased();
      if (verified.unlockedHeroId) {
        setStatusMessage(t('market.checkout.heroUnlocked', { title: titleFa }));
      } else if (verified.grantedGems > 0) {
        setStatusMessage(t('market.checkout.gemsGranted', { amount: toFa(verified.grantedGems) }));
      } else if (verified.royalPassUnlocked) {
        setStatusMessage(t('market.checkout.royalPassActivated'));
      } else {
        setStatusMessage(t('market.checkout.verified', { title: titleFa }));
      }
    } catch (err) {
      if (err instanceof MarketApiError && err.code === 'account_link_required') {
        setErrorMessage(err.message);
      } else {
        setErrorMessage(err instanceof Error ? err.message : t('market.checkout.paymentError'));
      }
    } finally {
      setBusySku(null);
    }
  };

  const handleDailyCosmeticPurchase = async (offer: MarketDailyCosmeticDto) => {
    if (busySku || offer.owned) return;
    setBusySku(offer.cosmeticId);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const key = `web-daily-${data?.dailyRotationDate ?? 'today'}-${offer.cosmeticId}`;
      await purchaseDailyCosmetic({ itemId: offer.cosmeticId, idempotencyKey: key });
      await onPurchased();
      setStatusMessage(t('market.daily.purchased', { name: offer.nameFa }));
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : t('market.errors.purchaseDailyFailed'));
    } finally {
      setBusySku(null);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="tazhib-card modal-panel"
        style={{ maxWidth: 920, width: '95vw', maxHeight: '88vh', display: 'flex', flexDirection: 'column', gap: 14 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex-between" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div>
            <h3 className="gold-text" style={{ margin: 0, fontSize: 20, fontWeight: 900 }}>
              {t('market.header.title')}
            </h3>
            <div style={{ fontSize: 11.5, color: '#94a3b8', marginTop: 3 }}>
              {t('market.header.subtitle')}
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            {wallet && (
              <>
                <span
                  style={{
                    padding: '5px 12px',
                    borderRadius: 999,
                    fontSize: 11.5,
                    fontWeight: 800,
                    background: 'rgba(250,204,21,0.12)',
                    border: '1px solid rgba(250,204,21,0.35)',
                    color: '#fde68a'
                  }}
                >
                  {t('market.wallet.gold', { amount: formatFaBalance(wallet.treasuryGold) })}
                </span>
                <span
                  style={{
                    padding: '5px 12px',
                    borderRadius: 999,
                    fontSize: 11.5,
                    fontWeight: 800,
                    background: 'rgba(27,228,212,0.12)',
                    border: '1px solid rgba(27,228,212,0.35)',
                    color: '#5eead4'
                  }}
                >
                  {t('market.wallet.gems', { amount: formatFaBalance(wallet.farrahGems) })}
                </span>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              className="btn-ghost-gold"
              style={{ padding: '6px 14px', borderRadius: 999, fontSize: 12 }}
            >
              {t('market.common.close')}
            </button>
          </div>
        </div>

        {isGuest && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              flexWrap: 'wrap',
              padding: '10px 14px',
              borderRadius: 12,
              background: 'rgba(245,158,11,0.14)',
              border: '1px solid rgba(245,158,11,0.45)',
              fontSize: 12,
              color: '#fde68a'
            }}
          >
            <span>{t('market.guestBanner.message')}</span>
            <button
              type="button"
              className="cta-luminous"
              onClick={onRequestLinkAccount}
              style={{ padding: '7px 14px', borderRadius: 999, fontSize: 11.5, fontWeight: 900 }}
            >
              {t('market.guestBanner.linkButton')}
            </button>
          </div>
        )}

        <div className="flex-between" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {[
              { id: 'heroes' as const, label: t('market.tabs.heroes', { count: toFa(data?.heroes.length ?? 0) }) },
              { id: 'daily' as const, label: t('market.tabs.daily', { count: toFa(data?.dailyCosmetics.length ?? 4) }) },
              { id: 'gems' as const, label: t('market.tabs.gems') }
            ].map((tabItem) => (
              <button
                key={tabItem.id}
                type="button"
                onClick={() => {
                  setTab(tabItem.id);
                  setErrorMessage(null);
                  setStatusMessage(null);
                }}
                className={tab === tabItem.id ? 'cta-luminous' : 'btn-ghost-gold'}
                style={{ padding: '7px 14px', borderRadius: 999, fontSize: 12, fontWeight: 800 }}
              >
                {tabItem.label}
              </button>
            ))}
          </div>

          {tab !== 'daily' && (
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: '#cbd5e1' }}>
              <span>{t('market.gateway.label')}</span>
              <select
                value={provider}
                onChange={(e) => setProvider(e.target.value as PaymentProvider)}
                style={{
                  background: 'rgba(15,23,42,0.85)',
                  color: '#fef3c7',
                  border: '1px solid rgba(252,211,77,0.35)',
                  borderRadius: 10,
                  padding: '5px 10px',
                  fontSize: 11.5
                }}
              >
                {(data?.supportedProviders ?? ['zarinpal', 'cafebazaar', 'myket', 'google_play', 'apple_storekit']).map(
                  (p) => (
                    <option key={p} value={p}>
                      {getProviderLabel(p)}
                    </option>
                  )
                )}
              </select>
            </label>
          )}
        </div>

        {statusMessage && (
          <div
            style={{
              padding: '9px 14px',
              borderRadius: 10,
              background: 'rgba(16,185,129,0.16)',
              border: '1px solid rgba(16,185,129,0.45)',
              color: '#6ee7b7',
              fontSize: 12
            }}
          >
            ✓ {statusMessage}
          </div>
        )}
        {errorMessage && (
          <div
            style={{
              padding: '9px 14px',
              borderRadius: 10,
              background: 'rgba(239,68,68,0.16)',
              border: '1px solid rgba(239,68,68,0.45)',
              color: '#fca5a5',
              fontSize: 12
            }}
          >
            {errorMessage}
          </div>
        )}

        <div style={{ overflowY: 'auto', flex: 1, paddingLeft: 4 }}>
          {!data ? (
            <div style={{ textAlign: 'center', padding: 32, color: '#94a3b8' }}>{t('market.loading')}</div>
          ) : tab === 'heroes' ? (
            <HeroShopTab
              heroes={data.heroes}
              assetUrls={assetUrls}
              isGuest={isGuest}
              busySku={busySku}
              onRequestLinkAccount={onRequestLinkAccount}
              onCheckout={handleRealMoneyCheckout}
            />
          ) : tab === 'daily' ? (
            <DailyShowcaseTab
              offers={data.dailyCosmetics}
              remainingSeconds={remainingDailySec}
              busySku={busySku}
              onPurchase={handleDailyCosmeticPurchase}
            />
          ) : (
            <GemPacksTab
              royalPass={data.royalPass}
              gemPacks={data.gemPacks}
              isGuest={isGuest}
              busySku={busySku}
              onRequestLinkAccount={onRequestLinkAccount}
              onCheckout={handleRealMoneyCheckout}
            />
          )}
        </div>
      </div>
    </div>
  );
};
