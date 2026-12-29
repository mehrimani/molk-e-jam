import { toFa } from '@molk/theme';
import { t } from '@molk/i18n';

export function formatFaNumber(value: number): string {
  return toFa(Math.trunc(value));
}

export function formatFaBalance(amount: number): string {
  const sep = t('format.thousandsSep');
  const abs = Math.abs(Math.trunc(amount));
  const formatted = String(abs).replace(/\B(?=(\d{3})+(?!\d))/g, sep);
  const signed = amount < 0 ? `-${formatted}` : formatted;
  return toFa(signed);
}

export function formatCountdownFa(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hours > 0) {
    return toFa(`${pad(hours)}:${pad(mins)}:${pad(secs)}`);
  }
  return toFa(`${pad(mins)}:${pad(secs)}`);
}

export function formatPriceIrr(amountIrr: number): string {
  return formatFaBalance(amountIrr);
}
