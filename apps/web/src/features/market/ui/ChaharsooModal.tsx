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

function getProviderLabel(provider: PaymentProvider): string {
  switch (provider) {
    case 'zarinpal':
      return t('market.providers.zarinpal');
    case 'cafebazaar':
      return t('market.providers.cafebazaar');
    case 'myket':
      return t('market.providers.myket');
    case 'google_play':
      return t('market.providers.google_play');
    case 'apple_storekit':
      return t('market.providers.apple_storekit');
  }
}

const RARITY_STYLES: Record<string, { color: string; bg: string }> = {
  common: { color: '#cbd5e1', bg: 'rgba(148,163,184,0.16)' },
  rare: { color: '#38bdf8', bg: 'rgba(56,189,248,0.16)' },
  epic: { color: '#c084fc', bg: 'rgba(192,132,252,0.18)' },
  legendary: { color: '#facc15', bg: 'rgba(250,204,21,0.18)' }
};

function getRarityMeta(rarity: string): { labelFa: string; color: string; bg: string } {
  switch (rarity) {
    case 'rare':
      return { labelFa: t('market.rarity.rare'), ...RARITY_STYLES.rare };
    case 'epic':
      return { labelFa: t('market.rarity.epic'), ...RARITY_STYLES.epic };
    case 'legendary':
      return { labelFa: t('market.rarity.legendary'), ...RARITY_STYLES.legendary };
    default:
      return { labelFa: t('market.rarity.common'), ...RARITY_STYLES.common };
  }
}

function formatIrr(amountIrr: number): string {
  const toman = Math.round(amountIrr / 10);
  return t('market.price.irr', {
    toman: formatFaBalance(toman),
    rial: formatFaBalance(amountIrr)
  });
}

function formatUsd(amountUsd: number): string {
  return `$${amountUsd.toFixed(2)} USD`;
}

function formatCountdownFa(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const h = String(Math.floor(clamped / 3600)).padStart(2, '0');
  const m = String(Math.floor((clamped % 3600) / 60)).padStart(2, '0');
  const s = String(clamped % 60).padStart(2, '0');
  return toFa(`${h}:${m}:${s}`);
}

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
  const currency: PaymentCurrency = provider === 'google_play' || provider === 'apple_storekit' ? 'USD' : 'IRR';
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
        {/* Header */}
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

        {/* Guest Guard Banner */}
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
            <span>
              {t('market.guestBanner.message')}
            </span>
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

        {/* 3 Main Tabs + Gateway Selector */}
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

        {/* Feedback Alerts */}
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

        {/* Tab Body */}
        <div style={{ overflowY: 'auto', flex: 1, paddingLeft: 4 }}>
          {!data ? (
            <div style={{ textAlign: 'center', padding: 32, color: '#94a3b8' }}>{t('market.loading')}</div>
          ) : tab === 'heroes' ? (
            data.heroes.length === 0 ? (
              <div style={{ textAlign: 'center', padding: 32, color: '#fde68a' }}>
                {t('market.heroes.allUnlocked')}
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: 12 }}>
                {data.heroes.map((hero) => (
                  <div
                    key={hero.skuId}
                    style={{
                      padding: 14,
                      borderRadius: 14,
                      background: 'rgba(15,23,42,0.68)',
                      border: '1px solid rgba(252,211,77,0.28)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8
                    }}
                  >
                    <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                      {assetUrls[hero.heroAssetKey] && (
                        <img
                          src={assetUrls[hero.heroAssetKey]}
                          alt={hero.heroName}
                          style={{
                            width: 56,
                            height: 56,
                            borderRadius: 12,
                            objectFit: 'cover',
                            border: '1px solid rgba(252,211,77,0.4)'
                          }}
                        />
                      )}
                      <div>
                        <div className="gold-text" style={{ fontSize: 15, fontWeight: 900 }}>
                          {hero.heroName}
                        </div>
                        <div style={{ fontSize: 11, color: '#94a3b8' }}>{hero.heroTitle}</div>
                        <span
                          style={{
                            display: 'inline-block',
                            marginTop: 4,
                            fontSize: 10,
                            padding: '2px 8px',
                            borderRadius: 999,
                            background: 'rgba(245,158,11,0.16)',
                            color: '#fcd34d'
                          }}
                        >
                          {t('market.heroes.directPurchaseBadge')}
                        </span>
                      </div>
                    </div>

                    <div style={{ fontSize: 11.5, color: '#cbd5e1', lineHeight: 1.5 }}>
                      <strong style={{ color: '#5eead4' }}>{t('market.heroes.specialPower', { powerName: hero.powerName })}</strong> {hero.powerDesc}
                    </div>

                    <div
                      style={{
                        marginTop: 'auto',
                        paddingTop: 8,
                        borderTop: '1px solid rgba(255,255,255,0.08)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 6
                      }}
                    >
                      <div style={{ fontSize: 11.5, color: '#fef3c7', fontWeight: 800 }}>
                        {formatIrr(hero.priceIrr)}
                      </div>
                      <div style={{ fontSize: 11, color: '#94a3b8' }}>{t('market.heroes.usdPrice', { price: formatUsd(hero.priceUsd) })}</div>
                      <button
                        type="button"
                        disabled={busySku !== null}
                        onClick={() =>
                          isGuest ? onRequestLinkAccount() : handleRealMoneyCheckout(hero.skuId, hero.heroName)
                        }
                        className="cta-luminous"
                        style={{ padding: '8px 12px', borderRadius: 10, fontSize: 12, fontWeight: 900 }}
                      >
                        {isGuest
                          ? t('market.actions.linkAccountFirst')
                          : busySku === hero.skuId
                            ? t('market.actions.verifyingGateway')
                            : t('market.heroes.unlockButton')}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : tab === 'daily' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="flex-between" style={{ fontSize: 12, color: '#cbd5e1' }}>
                <span>{t('market.daily.subtitle')}</span>
                <span style={{ color: '#fde68a', fontWeight: 800 }}>
                  {t('market.daily.resetsIn', { time: formatCountdownFa(remainingDailySec) })}
                </span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 12 }}>
                {data.dailyCosmetics.map((item) => {
                  const rarity = getRarityMeta(item.rarity);
                  const currencyFa =
                    item.currency === 'farrah_gems' ? t('market.currency.farrahGems') : t('market.currency.treasuryGold');
                  return (
                    <div
                      key={item.cosmeticId}
                      style={{
                        padding: 14,
                        borderRadius: 14,
                        background: 'rgba(15,23,42,0.68)',
                        border: `1px solid ${item.owned ? 'rgba(16,185,129,0.45)' : 'rgba(252,211,77,0.22)'}`,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8
                      }}
                    >
                      <div className="flex-between">
                        <span
                          style={{
                            fontSize: 10,
                            fontWeight: 800,
                            padding: '2px 8px',
                            borderRadius: 999,
                            color: rarity.color,
                            background: rarity.bg
                          }}
                        >
                          {rarity.labelFa} • {item.categoryFa}
                        </span>
                        <span
                          style={{
                            width: 12,
                            height: 12,
                            borderRadius: '50%',
                            background: item.badgeColor
                          }}
                        />
                      </div>
                      <div style={{ fontSize: 14, fontWeight: 900, color: '#fef3c7' }}>{item.nameFa}</div>
                      <div style={{ fontSize: 11.5, color: '#94a3b8', lineHeight: 1.5 }}>{item.descriptionFa}</div>
                      <button
                        type="button"
                        disabled={item.owned || busySku !== null}
                        onClick={() => handleDailyCosmeticPurchase(item)}
                        className={item.owned ? 'btn-ghost-gold' : 'cta-luminous'}
                        style={{
                          marginTop: 'auto',
                          padding: '8px 12px',
                          borderRadius: 10,
                          fontSize: 12,
                          fontWeight: 900,
                          opacity: item.owned ? 0.6 : 1
                        }}
                      >
                        {item.owned
                          ? t('market.daily.owned')
                          : busySku === item.cosmeticId
                            ? t('market.daily.purchasing')
                            : t('market.daily.buyFor', { price: toFa(item.price), currency: currencyFa })}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {/* Royal Pass Featured Card */}
              <div
                style={{
                  padding: 16,
                  borderRadius: 16,
                  background: 'linear-gradient(135deg, rgba(250,204,21,0.16), rgba(15,23,42,0.85))',
                  border: '1px solid rgba(250,204,21,0.5)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 12
                }}
              >
                <div style={{ maxWidth: 520 }}>
                  <div className="gold-text" style={{ fontSize: 17, fontWeight: 900 }}>
                    👑 {data.royalPass.titleFa}
                  </div>
                  <div style={{ fontSize: 12, color: '#cbd5e1', marginTop: 4 }}>{data.royalPass.subtitleFa}</div>
                  <div style={{ fontSize: 11.5, color: '#fde68a', marginTop: 6, fontWeight: 800 }}>
                    {formatIrr(data.royalPass.priceIrr)} • {formatUsd(data.royalPass.priceUsd)}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={data.royalPass.owned || busySku !== null}
                  onClick={() =>
                    isGuest
                      ? onRequestLinkAccount()
                      : handleRealMoneyCheckout(data.royalPass.skuId, data.royalPass.titleFa)
                  }
                  className={data.royalPass.owned ? 'btn-ghost-gold' : 'cta-luminous'}
                  style={{ padding: '10px 18px', borderRadius: 999, fontSize: 12.5, fontWeight: 900 }}
                >
                  {data.royalPass.owned
                    ? t('market.royalPass.active')
                    : isGuest
                      ? t('market.actions.linkAccountFirst')
                      : busySku === data.royalPass.skuId
                        ? t('market.actions.verifying')
                        : t('market.royalPass.activate')}
                </button>
              </div>

              {/* Gem Packs */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 12 }}>
                {data.gemPacks.map((pack) => (
                  <div
                    key={pack.skuId}
                    style={{
                      padding: 14,
                      borderRadius: 14,
                      background: 'rgba(15,23,42,0.68)',
                      border: '1px solid rgba(27,228,212,0.32)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8
                    }}
                  >
                    <div className="flex-between">
                      <span style={{ fontSize: 15, fontWeight: 900, color: '#5eead4' }}>
                        {t('market.gems.amountLabel', { amount: toFa(pack.gemAmount) })}
                      </span>
                      {pack.bonusPercent > 0 && (
                        <span
                          style={{
                            fontSize: 10,
                            fontWeight: 900,
                            padding: '2px 7px',
                            borderRadius: 999,
                            background: 'rgba(16,185,129,0.2)',
                            color: '#6ee7b7'
                          }}
                        >
                          {t('market.gems.bonusPercent', { percent: toFa(pack.bonusPercent) })}
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: 12, fontWeight: 800, color: '#fef3c7' }}>{pack.titleFa}</div>
                    <div style={{ fontSize: 11, color: '#94a3b8' }}>{pack.subtitleFa}</div>
                    <div style={{ marginTop: 'auto', paddingTop: 6, fontSize: 11.5, color: '#fde68a', fontWeight: 800 }}>
                      {formatIrr(pack.priceIrr)}
                    </div>
                    <div style={{ fontSize: 11, color: '#94a3b8' }}>{formatUsd(pack.priceUsd)}</div>
                    <button
                      type="button"
                      disabled={busySku !== null}
                      onClick={() =>
                        isGuest ? onRequestLinkAccount() : handleRealMoneyCheckout(pack.skuId, pack.titleFa)
                      }
                      className="cta-luminous"
                      style={{ padding: '8px 12px', borderRadius: 10, fontSize: 12, fontWeight: 900 }}
                    >
                      {isGuest
                        ? t('market.gems.linkToBuy')
                        : busySku === pack.skuId
                          ? t('market.actions.verifying')
                          : t('market.gems.buyPack')}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
