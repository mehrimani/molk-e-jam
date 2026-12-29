export function moveCardIndex(ids: readonly string[], from: number, to: number): string[] {
  const copy = [...ids];
  if (
    !Number.isInteger(from) ||
    !Number.isInteger(to) ||
    from < 0 ||
    to < 0 ||
    from >= copy.length ||
    to >= copy.length ||
    from === to
  ) {
    return copy;
  }

  const [moved] = copy.splice(from, 1);
  copy.splice(to, 0, moved);
  return copy;
}
