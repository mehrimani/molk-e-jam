import type { RajazBroadcastEvent } from '@molk/contracts';
import type { RajazVerseDef } from '@molk/game-data';

/** Matches server RajazService.Cooldown (2 seconds). */
export const RAJAZ_COOLDOWN_MS = 2000;

const DEFAULT_MAX_PINNED_VERSES = 3;

export function getRajazCooldownRemainingSeconds(
  cooldownUntilMs: number,
  nowMs: number = Date.now()
): number {
  if (!Number.isFinite(cooldownUntilMs) || !Number.isFinite(nowMs)) return 0;
  const remainingMs = cooldownUntilMs - nowMs;
  if (remainingMs <= 0) return 0;
  return Math.ceil(remainingMs / 1000);
}

export function canSendRajaz(cooldownUntilMs: number, nowMs: number = Date.now()): boolean {
  return getRajazCooldownRemainingSeconds(cooldownUntilMs, nowMs) === 0;
}

export function isRajazSenderMuted(
  senderPlayerId: string,
  mutedPlayerIds: readonly string[]
): boolean {
  return mutedPlayerIds.includes(senderPlayerId);
}

export function filterMutedRajazBroadcasts(
  broadcasts: readonly RajazBroadcastEvent[],
  mutedPlayerIds: readonly string[]
): RajazBroadcastEvent[] {
  if (mutedPlayerIds.length === 0) return [...broadcasts];
  return broadcasts.filter((evt) => !isRajazSenderMuted(evt.senderPlayerId, mutedPlayerIds));
}

export function resolvePinnedRajazVerses(
  verses: readonly RajazVerseDef[],
  pinnedVerseIds: readonly string[],
  maxPins: number = DEFAULT_MAX_PINNED_VERSES
): RajazVerseDef[] {
  const cap = Number.isFinite(maxPins) && maxPins > 0 ? Math.floor(maxPins) : DEFAULT_MAX_PINNED_VERSES;
  const byId = new Map(verses.map((verse) => [verse.id, verse]));
  const seen = new Set<string>();
  const resolved: RajazVerseDef[] = [];

  for (const id of pinnedVerseIds) {
    if (seen.has(id)) continue;
    const verse = byId.get(id);
    if (!verse) continue;
    seen.add(id);
    resolved.push(verse);
    if (resolved.length >= cap) break;
  }

  return resolved.length > 0 ? resolved : verses.slice(0, cap);
}
