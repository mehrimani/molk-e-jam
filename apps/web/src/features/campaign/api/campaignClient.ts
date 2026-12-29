import type { CampaignOverview, CampaignStartResponse, GameState, TokenId } from '@molk/contracts';
import { authedFetch } from '../../auth/api/authClient';
import { t } from '@molk/i18n';

async function parseCampaignError(resp: Response, fallback: string): Promise<string> {
  try {
    const data = (await resp.json()) as { error?: string };
    return data.error || fallback;
  } catch {
    return fallback;
  }
}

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
  if (!resp.ok) {
    throw new Error(await parseCampaignError(resp, t('campaign.errors.fetchOverview')));
  }
  return (await resp.json()) as CampaignOverview;
}

export async function startCampaignChapter(
  chapter: number,
  tokenId?: TokenId
): Promise<CampaignStartResponse> {
  const resp = await authedFetch(`/api/campaign/${chapter}/start`, {
    method: 'POST',
    body: JSON.stringify(tokenId ? { tokenId } : {})
  });
  if (!resp.ok) {
    throw new Error(await parseCampaignError(resp, t('campaign.errors.startChapter')));
  }
  const data = (await resp.json()) as CampaignStartResponse;
  return {
    ...data,
    state: normalizeServerGameState(data.state)
  };
}
