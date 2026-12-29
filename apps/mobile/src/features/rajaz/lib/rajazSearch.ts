import type { RajazVerseDef } from '@molk/game-data';

export function normalizePersianSearchText(input: string): string {
  return input
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/\u200c/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function filterRajazVerses(verses: RajazVerseDef[], query: string): RajazVerseDef[] {
  const normalized = normalizePersianSearchText(query);
  if (!normalized) return verses;
  const tokens = normalized.split(' ').filter(Boolean);
  return verses.filter((v) => {
    const haystack = normalizePersianSearchText(`${v.fullText} ${v.heroFa} ${v.situationFa}`);
    return tokens.every((tok) => haystack.includes(tok));
  });
}
