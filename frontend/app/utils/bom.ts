// A product group's BOM line (cutting or sized) is identified by
// (partId, order), so the same part can appear more than once
// (Upper Combination #1, #2...).
interface BomLineRef {
  partId: string | null;
  order: number;
}

export function bomLineKey(line: BomLineRef): string {
  return `${line.partId}:${line.order}`;
}

// "Upper Combination #2" when the part repeats in the list (or a gap was left
// by removing #1), plain "Lining" when it appears once as #1.
export function bomLineLabel(
  partName: string,
  line: BomLineRef,
  allLines: BomLineRef[],
): string {
  const repeats =
    allLines.filter((l) => l.partId === line.partId).length > 1;
  return repeats || line.order > 1 ? `${partName} #${line.order}` : partName;
}

// Next free line number for a part: one past the highest in use, so removing
// #1 never renumbers #2 (products' material choices are attached to it).
export function nextBomLineOrder(
  partId: string,
  otherLines: BomLineRef[],
): number {
  const orders = otherLines
    .filter((l) => l.partId === partId)
    .map((l) => l.order);
  return orders.length ? Math.max(...orders) + 1 : 1;
}

// Parts offered for a BOM section: those defaulting to that kind or to either
// kind, plus any part already selected there (so existing lines still render).
export function partsForKind<
  T extends { id: string; defaultKind?: string | null },
>(parts: T[] | undefined, kind: string, selectedIds: (string | null)[]): T[] {
  return (parts ?? []).filter(
    (part) =>
      !part.defaultKind ||
      part.defaultKind === kind ||
      selectedIds.includes(part.id),
  );
}

// Compacts a sized material's sizes into ranges per gender, e.g.
// [{ gender: 'WOMEN', ranges: '36–39, 41' }]. Consecutive EU sizes (step ≤ 1,
// so half sizes stay in one run) are joined; non-numeric sizes are listed.
export function summarizeSizes<T extends { eu: string; gender: string }>(
  sizes: T[],
): { gender: T['gender']; ranges: string }[] {
  const byGender = new Map<T['gender'], T[]>();
  for (const size of sizes) {
    byGender.set(size.gender, [...(byGender.get(size.gender) ?? []), size]);
  }

  return [...byGender.entries()].map(([gender, list]) => {
    const sorted = [...list].sort((a, b) => Number(a.eu) - Number(b.eu));
    const runs: string[][] = [];
    for (const { eu } of sorted) {
      const run = runs[runs.length - 1];
      const prev = run?.[run.length - 1];
      if (run && prev !== undefined && Number(eu) - Number(prev) <= 1) {
        run.push(eu);
      } else {
        runs.push([eu]);
      }
    }
    const ranges = runs
      .map((run) =>
        run.length > 1 ? `${run[0]}–${run[run.length - 1]}` : run[0],
      )
      .join(', ');
    return { gender, ranges };
  });
}
