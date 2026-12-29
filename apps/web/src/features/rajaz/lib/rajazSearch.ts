import type { RajazSituation, RajazVerseDef } from '@molk/game-data';

export function normalizePersianSearchText(input: string): string {
  return input
    .replace(/[\u064B-\u065F\u0670]/g, '') // strip Arabic/Persian diacritics (harakat)
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/\u200c/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function filterRajazVerses(
  verses: RajazVerseDef[],
  query: string,
  situation: RajazSituation | 'all' = 'all'
): RajazVerseDef[] {
  const normalizedQuery = normalizePersianSearchText(query);
  return verses.filter((v) => {
    if (situation !== 'all' && v.situation !== situation) {
      return false;
    }
    if (!normalizedQuery) {
      return true;
    }
    const haystack = normalizePersianSearchText(
      `${v.fullText} ${v.heroFa} ${v.situationFa} ${v.tags.join(' ')}`
    );
    return haystack.includes(normalizedQuery);
  });
}
