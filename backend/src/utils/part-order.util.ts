// A part's `order` is its position, kept as 1…n without gaps. Given the parts
// in their current order, moves `id` to `position` (1-based, clamped to the
// list) and shifts the ones in between by one. Without an id or a position the
// order stays as it is, which still closes any gaps (after a delete).
//
// Returns only the parts whose `order` changes.
export function partOrderChanges(
  parts: { id: number; order: number }[],
  id: number | null,
  position?: number | null,
): { id: number; order: number }[] {
  const ids = parts.map((p) => p.id);
  if (id !== null && position != null) {
    const from = ids.indexOf(id);
    if (from !== -1) ids.splice(from, 1);
    const index = Math.min(Math.max(position - 1, 0), ids.length);
    ids.splice(index, 0, id);
  }
  const current = new Map(parts.map((p) => [p.id, p.order]));
  return ids
    .map((partId, index) => ({ id: partId, order: index + 1 }))
    .filter((p) => current.get(p.id) !== p.order);
}
