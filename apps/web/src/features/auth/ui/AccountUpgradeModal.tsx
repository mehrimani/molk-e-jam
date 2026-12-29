import React, { useState } from 'react';
import type { PlayerProfile } from '@molk/contracts';
import { t } from '@molk/i18n';
import { linkOAuth, requestOtp, verifyOtp } from '../api/authClient';
import { NavCrestSvg } from '../../../shared/ui/TazhibSvgs';

interface AccountUpgradeModalProps {
  visible: boolean;
  profile: PlayerProfile | null;
  onClose: () => void;
  onUpgraded: (profile: PlayerProfile) => void;
}

export const AccountUpgradeModal: React.FC<AccountUpgradeModalProps> = ({
  visible,
  profile,
  onClose,
  onUpgraded
}) => {
  const [phoneNumber, setPhoneNumber] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!visible) return null;

  const handleRequestOtp = async () => {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await requestOtp(phoneNumber);
      setOtpSent(true);
      setMessage(t('auth.upgradeModal.otpSentMessage'));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('auth.errors.requestOtp'));
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async () => {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const updated = await verifyOtp(phoneNumber, otpCode);
      onUpgraded(updated);
      setMessage(t('auth.upgradeModal.otpLinkedMessage'));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('auth.errors.verifyOtpFallback'));
    } finally {
      setBusy(false);
    }
  };

  const handleOAuth = async (provider: 'google' | 'apple') => {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const token = `${provider}-web-${profile?.userId ?? Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      const updated = await linkOAuth(provider, token);
      onUpgraded(updated);
      setMessage(t('auth.upgradeModal.oauthLinkedMessage', { provider: provider === 'google' ? 'Google' : 'Apple' }));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('auth.errors.linkOAuth'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" style={{ zIndex: 1200 }} onClick={onClose}>
      <div
        className="tazhib-card modal-panel"
        style={{ maxWidth: 460, width: '92vw', textAlign: 'right' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex-center" style={{ flexDirection: 'column', marginBottom: 12 }}>
          <NavCrestSvg width={100} height={18} />
          <h3 className="gold-text" style={{ margin: '6px 0 4px' }}>
            {t('auth.upgradeModal.title')}
          </h3>
          <p className="muted-sm" style={{ margin: 0, textAlign: 'center', fontSize: 12 }}>
            {profile?.isGuest
              ? t('auth.upgradeModal.guestDescription')
              : t('auth.upgradeModal.connectedDescription', {
                  identifier: profile?.phoneNumber || profile?.oauthProvider || profile?.authType || ''
                })}
          </p>
        </div>

        {/* Mobile OTP Section */}
        <div
          style={{
            padding: 12,
            borderRadius: 14,
            background: 'rgba(255,255,255,0.04)',
            border: '1px solid rgba(252,211,77,0.2)',
            marginBottom: 12
          }}
        >
          <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 8 }}>{t('auth.upgradeModal.otpSectionTitle')}</div>
          <div style={{ display: 'flex', gap: 8, marginBottom: otpSent ? 8 : 0 }}>
            <input
              type="tel"
              dir="ltr"
              placeholder="+989123456789"
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              style={{
                flex: 1,
                padding: '8px 12px',
                borderRadius: 10,
                border: '1px solid rgba(252,211,77,0.25)',
                background: 'rgba(0,0,0,0.25)',
                color: '#fff',
                fontSize: 13
              }}
            />
            <button
              type="button"
              disabled={busy || phoneNumber.trim().length < 10}
              onClick={handleRequestOtp}
              className="btn-ghost-gold"
              style={{ padding: '8px 14px', borderRadius: 10, fontSize: 12 }}
            >
              {t('auth.upgradeModal.sendCode')}
            </button>
          </div>

          {otpSent && (
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                type="text"
                dir="ltr"
                placeholder={t('auth.upgradeModal.otpPlaceholder')}
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value)}
                style={{
                  flex: 1,
                  padding: '8px 12px',
                  borderRadius: 10,
                  border: '1px solid rgba(252,211,77,0.25)',
                  background: 'rgba(0,0,0,0.25)',
                  color: '#fff',
                  fontSize: 13
                }}
              />
              <button
                type="button"
                disabled={busy || otpCode.trim().length < 4}
                onClick={handleVerifyOtp}
                className="cta-luminous"
                style={{ padding: '8px 16px', borderRadius: 10, fontSize: 12 }}
              >
                {t('auth.upgradeModal.verifyAndLink')}
              </button>
            </div>
          )}
        </div>

        {/* Google / Apple Section */}
        <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
          <button
            type="button"
            disabled={busy}
            onClick={() => handleOAuth('google')}
            className="btn-ghost-gold"
            style={{ flex: 1, padding: '10px 12px', borderRadius: 12, fontSize: 12 }}
          >
            {t('auth.upgradeModal.linkGoogle')}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => handleOAuth('apple')}
            className="btn-ghost-gold"
            style={{ flex: 1, padding: '10px 12px', borderRadius: 12, fontSize: 12 }}
          >
            {t('auth.upgradeModal.linkApple')}
          </button>
        </div>

        {message && (
          <div style={{ color: '#4ade80', fontSize: 12, textAlign: 'center', marginBottom: 10, fontWeight: 700 }}>
            {message}
          </div>
        )}
        {error && (
          <div style={{ color: '#f87171', fontSize: 12, textAlign: 'center', marginBottom: 10, fontWeight: 700 }}>
            {error}
          </div>
        )}

        <div className="flex-center">
          <button
            type="button"
            onClick={onClose}
            className="btn-ghost-gold"
            style={{ padding: '8px 22px', borderRadius: 999, fontSize: 12 }}
          >
            {t('auth.upgradeModal.close')}
          </button>
        </div>
      </div>
    </div>
  );
};
