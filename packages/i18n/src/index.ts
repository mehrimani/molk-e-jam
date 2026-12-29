import fa from './locales/fa.json' with { type: 'json' };

export type LocaleId = 'fa';
export type TranslationParams = Record<string, string | number>;

type NestedKeys<T, Prefix extends string = ''> = T extends string
  ? Prefix
  : {
      [K in keyof T & string]: NestedKeys<T[K], Prefix extends '' ? K : `${Prefix}.${K}`>;
    }[keyof T & string];

export type TranslationKey = NestedKeys<typeof fa>;

const LOCALES: Record<LocaleId, Record<string, unknown>> = {
  fa: fa as unknown as Record<string, unknown>
};

let activeLocale: LocaleId = 'fa';

export function getLocale(): LocaleId {
  return activeLocale;
}

export function setLocale(locale: LocaleId): void {
  activeLocale = locale;
}

function lookup(dict: Record<string, unknown>, key: string): string | undefined {
  const parts = key.split('.');
  let cur: unknown = dict;
  for (const part of parts) {
    if (cur && typeof cur === 'object' && part in (cur as Record<string, unknown>)) {
      cur = (cur as Record<string, unknown>)[part];
    } else {
      return undefined;
    }
  }
  return typeof cur === 'string' ? cur : undefined;
}

function interpolate(template: string, params?: TranslationParams): string {
  if (!params) return template;
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, name: string) =>
    name in params ? String(params[name]) : `{{${name}}}`
  );
}

/**
 * Strictly typed translation lookup from the active locale JSON (default: fa.json).
 */
export function t(key: TranslationKey, params?: TranslationParams): string {
  const value = lookup(LOCALES[activeLocale], key) ?? lookup(LOCALES.fa, key) ?? key;
  return interpolate(value, params);
}

/**
 * Dynamic translation lookup for runtime-computed keys (e.g. category/status enums).
 */
export function td(key: string, params?: TranslationParams, fallback?: string): string {
  const value = lookup(LOCALES[activeLocale], key) ?? lookup(LOCALES.fa, key) ?? fallback ?? key;
  return interpolate(value, params);
}

export { fa };
