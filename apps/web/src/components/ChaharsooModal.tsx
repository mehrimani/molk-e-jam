import React, { useEffect, useState } from 'react';
import type {
  MarketDailyCosmeticDto,
  MarketOverviewDto,
  PaymentCurrency,
  PaymentProvider,
  PlayerProfile,
  WalletSnapshot
} from '@molk/contracts';
import { toFa } from '@molk/theme';
import { initiateIap, MarketApiError, purchaseDailyCosmetic, verifyIap } from '../services/marketClient';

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

const PROVIDER_LABELS: Record<PaymentProvider, string> = {
  zarinpal: 'زرین‌پال (ریال)',
  cafebazaar: 'کافه‌بازار (ریال)',
  myket: 'مایکت (ریال)',
  google_play: 'Google Play (USD)',
  apple_storekit: 'Apple StoreKit (USD)'
};

const RARITY_META: Record<string, { labelFa: string; color: string; bg: string }> = {
  common: { labelFa: 'رایج', color: '#cbd5e1', bg: 'rgba(148,163,184,0.16)' },
  rare: { labelFa: 'کمیاب', color: '#38bdf8', bg: 'rgba(56,189,248,0.16)' },
  epic: { labelFa: 'حماسی', color: '#c084fc', bg: 'rgba(192,132,252,0.18)' },
  legendary: { labelFa: 'کیانی', color: '#facc15', bg: 'rgba(250,204,21,0.18)' }
};

function formatIrr(amountIrr: number): string {
  const toman = Math.round(amountIrr / 10);
  return `${toFa(toman.toLocaleString('en-US')).replace(/,/g, '٬')} تومان (${toFa(amountIrr.toLocaleString('en-US')).replace(/,/g, '٬')} ریال)`;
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
      setErrorMessage('برای خرید با پول واقعی، ابتدا باید اکانت مهمان خود را به شماره موبایل یا Google/Apple متصل کنید.');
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
        setStatusMessage(`پهلوان «${titleFa}» با موفقیت آزاد شد و به کلکسیون شما پیوست.`);
      } else if (verified.grantedGems > 0) {
        setStatusMessage(`${toFa(verified.grantedGems)} گوهرِ فَرّه به خزانهٔ شما افزوده شد.`);
      } else if (verified.royalPassUnlocked) {
        setStatusMessage('پیمانِ شاهیِ فصل با موفقیت فعال شد.');
      } else {
        setStatusMessage(`خرید «${titleFa}» با موفقیت تأیید شد.`);
      }
    } catch (err) {
      if (err instanceof MarketApiError && err.code === 'account_link_required') {
        setErrorMessage(err.message);
      } else {
        setErrorMessage(err instanceof Error ? err.message : 'خطا در انجام پرداخت');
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
      setStatusMessage(`قلم تزئینی «${offer.nameFa}» به گنجینهٔ شما افزوده شد.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'خطا در خرید قلم تزئینی');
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
              🏛️ چارسویِ کاروان
            </h3>
            <div style={{ fontSize: 11.5, color: '#94a3b8', marginTop: 3 }}>
              ۶ پهلوان غیرآغازین منحصراً با خرید مستقیم • ویترین روزانهٔ تزئینی • اصل مطلق صفر Pay-to-Win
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
                  زرِ خزانه: {toFa(wallet.treasuryGold.toLocaleString('en-US')).replace(/,/g, '٬')}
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
                  گوهرِ فَرّه: {toFa(wallet.farrahGems.toLocaleString('en-US')).replace(/,/g, '٬')}
                </span>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              className="btn-ghost-gold"
              style={{ padding: '6px 14px', borderRadius: 999, fontSize: 12 }}
            >
              بستن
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
              ⚠️ حساب شما مهمان است. پیش از خرید با پول واقعی (پهلوانان، گوهرِ فَرّه یا پیمانِ شاهی) باید اکانت خود را به موبایل (OTP) یا Google/Apple متصل کنید تا خریدهایتان برای همیشه حفظ شود.
            </span>
            <button
              type="button"
              className="cta-luminous"
              onClick={onRequestLinkAccount}
              style={{ padding: '7px 14px', borderRadius: 999, fontSize: 11.5, fontWeight: 900 }}
            >
              اتصال اکانت مهمان
            </button>
          </div>
        )}

        {/* 3 Main Tabs + Gateway Selector */}
        <div className="flex-between" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {[
              { id: 'heroes' as const, label: `پهلوانان با خرید مستقیم (${toFa(data?.heroes.length ?? 0)})` },
              { id: 'daily' as const, label: `ویترین روزانه (${toFa(data?.dailyCosmetics.length ?? 4)})` },
              { id: 'gems' as const, label: 'خزانهٔ گوهر و پیمانِ شاهی' }
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTab(t.id);
                  setErrorMessage(null);
                  setStatusMessage(null);
                }}
                className={tab === t.id ? 'cta-luminous' : 'btn-ghost-gold'}
                style={{ padding: '7px 14px', borderRadius: 999, fontSize: 12, fontWeight: 800 }}
              >
                {t.label}
              </button>
            ))}
          </div>

          {tab !== 'daily' && (
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: '#cbd5e1' }}>
              <span>درگاه پرداخت:</span>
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
                      {PROVIDER_LABELS[p]}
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
            <div style={{ textAlign: 'center', padding: 32, color: '#94a3b8' }}>در حال بارگذاری چارسویِ کاروان...</div>
          ) : tab === 'heroes' ? (
            data.heroes.length === 0 ? (
              <div style={{ textAlign: 'center', padding: 32, color: '#fde68a' }}>
                تمام ۱۰ پهلوان شاهنامه برای اکانت شما آزاد شده‌اند!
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
                          خرید مستقیم (پول واقعی)
                        </span>
                      </div>
                    </div>

                    <div style={{ fontSize: 11.5, color: '#cbd5e1', lineHeight: 1.5 }}>
                      <strong style={{ color: '#5eead4' }}>فَرّهٔ ویژه ({hero.powerName}):</strong> {hero.powerDesc}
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
                      <div style={{ fontSize: 11, color: '#94a3b8' }}>قیمت ارزی: {formatUsd(hero.priceUsd)}</div>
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
                          ? 'ابتدا اکانت را متصل کنید'
                          : busySku === hero.skuId
                            ? 'در حال تأیید درگاه...'
                            : 'آزادسازی دائمی پهلوان'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : tab === 'daily' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="flex-between" style={{ fontSize: 12, color: '#cbd5e1' }}>
                <span>ویترین روزانهٔ اقلام تزئینی (چرخش هر ۲۴ ساعت بر پایهٔ زمان سرور)</span>
                <span style={{ color: '#fde68a', fontWeight: 800 }}>
                  تجدید در {formatCountdownFa(remainingDailySec)}
                </span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 12 }}>
                {data.dailyCosmetics.map((item) => {
                  const rarity = RARITY_META[item.rarity] ?? RARITY_META.common;
                  const currencyFa = item.currency === 'farrah_gems' ? 'گوهرِ فَرّه' : 'زرِ خزانه';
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
                          ? 'موجود در گنجینه ✓'
                          : busySku === item.cosmeticId
                            ? 'در حال خرید...'
                            : `خرید با ${toFa(item.price)} ${currencyFa}`}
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
                    ? 'پیمانِ شاهی فعال است ✓'
                    : isGuest
                      ? 'ابتدا اکانت را متصل کنید'
                      : busySku === data.royalPass.skuId
                        ? 'در حال تأیید...'
                        : 'فعال‌سازی پیمانِ شاهی'}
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
                        💎 {toFa(pack.gemAmount)} گوهرِ فَرّه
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
                          +{toFa(pack.bonusPercent)}٪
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
                        ? 'اتصال اکانت برای خرید'
                        : busySku === pack.skuId
                          ? 'در حال تأیید...'
                          : 'خرید بستهٔ گوهر'}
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
