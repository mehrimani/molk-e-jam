import type { CampaignOverview, CampaignStartResponse, GameState, TokenId } from '@molk/contracts';
import { t } from '@molk/i18n';
import { authedFetch } from '../../auth/api/authClient';
import { readJsonOrThrow } from '../../../shared/api/httpClient';

/**
 * Normalizes a C# server GameState JSON payload to match the TypeScript GameState shape
 * (bankSupply / decks / peekModal) expected by BoardView.
 */
export function normalizeServerGameState(raw: unknown): GameState {
  const s = raw as Record<string, unknown>;
  const bankSupply =
    (s.bankSupply as { caravanserais: number; fortresses: number } | undefined) ?? {
      caravanserais: typeof s.bankCaravanserais === 'number' ? s.bankCaravanserais : 32,
      fortresses: typeof s.bankFortresses === 'number' ? s.bankFortresses : 12
    };

  const decks =
    (s.decks as GameState['decks'] | undefined) ?? {
      chance: (Array.isArray(s.chanceDeck) ? s.chanceDeck : []) as GameState['decks']['chance'],
      chest: (Array.isArray(s.chestDeck) ? s.chestDeck : []) as GameState['decks']['chest']
    };

  return {
    ...(s as unknown as GameState),
    bankSupply,
    decks,
    peekModal: (s.peekModal as GameState['peekModal']) ?? null
  };
}

export async function fetchCampaignOverview(): Promise<CampaignOverview> {
  const resp = await authedFetch('/api/campaign');
  return readJsonOrThrow<CampaignOverview>(resp, t('campaign.errors.fetchOverview'));
}

export async function startCampaignChapter(
  chapter: number,
  tokenId?: TokenId
): Promise<CampaignStartResponse> {
  const resp = await authedFetch(`/api/campaign/${chapter}/start`, {
    method: 'POST',
    body: JSON.stringify(tokenId ? { tokenId } : {})
  });
  const data = await readJsonOrThrow<CampaignStartResponse>(resp, t('campaign.errors.startChapter'));
  return {
    ...data,
    state: normalizeServerGameState(data.state)
  };
}
