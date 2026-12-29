export function computeRemainingSeconds(
  endsAtUtc: string | null | undefined,
  nowMs: number = Date.now()
): number {
  if (!endsAtUtc || !Number.isFinite(nowMs)) return 0;
  const endsAtMs = Date.parse(endsAtUtc);
  if (!Number.isFinite(endsAtMs)) return 0;
  const remainingMs = endsAtMs - nowMs;
  if (remainingMs <= 0) return 0;
  return Math.ceil(remainingMs / 1000);
}
