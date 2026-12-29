import { toFa } from '@molk/theme';
import { t } from '@molk/i18n';

export function formatCountdownFa(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const h = String(Math.floor(clamped / 3600)).padStart(2, '0');
  const m = String(Math.floor((clamped % 3600) / 60)).padStart(2, '0');
  const s = String(clamped % 60).padStart(2, '0');
  return toFa(`${h}:${m}:${s}`);
}

export function formatEventRemainingFa(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const days = Math.floor(clamped / 86400);
  const hours = Math.floor((clamped % 86400) / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  if (days > 0) {
    return t('format.daysHoursRemaining', { days: toFa(days), hours: toFa(hours) });
  }
  if (hours > 0) {
    return t('format.hoursMinutesRemaining', { hours: toFa(hours), mins: toFa(mins) });
  }
  return t('format.countdownRemaining', { countdown: formatCountdownFa(clamped) });
}

export function formatFaBalance(value: number): string {
  return toFa(value.toLocaleString('en-US')).replace(/,/g, t('format.thousandsSep'));
}
