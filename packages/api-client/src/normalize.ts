import type { GameState } from '@molk/contracts';

/**
 * Normalizes a C# server GameState JSON payload to match the shared TypeScript GameState shape.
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
