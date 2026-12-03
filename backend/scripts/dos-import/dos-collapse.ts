import { DosLine, DosProduct } from './dos-bom.types';

export interface SingleLineDrop {
  oldCode: string;
  name: string;
  part: string;
  kept: string;
  dropped: string[];
}

// One line per non-repeatable part. The old data repeats some (STANDARS has
// double rows for 142 products, a sole may sit in both STANDAR and STANDARS,
// and FULLSOCK sizes were separate lines). Identical lines merge; when they
// differ, keep the material the model's other colorways use most (ties: the
// first line) and report the dropped ones.
//
// Rewrites each product's `lines` in place. `merged` counts the (product,
// part) pairs that had 2+ lines; `drops` lists those whose lines named
// different materials.
export function collapseSingleLines(
  products: DosProduct[],
  repeatable: ReadonlySet<string>,
): { merged: number; drops: SingleLineDrop[] } {
  const usage = new Map<string, Map<string, number>>(); // model|part → material → products
  for (const p of products) {
    const seen = new Set<string>();
    for (const [part, material] of p.lines) {
      if (repeatable.has(part)) continue;
      if (seen.has(`${part}|${material}`)) continue; // count each product once
      seen.add(`${part}|${material}`);
      const key = `${p.model}|${part}`;
      const counts = usage.get(key) ?? new Map<string, number>();
      counts.set(material, (counts.get(material) ?? 0) + 1);
      usage.set(key, counts);
    }
  }

  let merged = 0;
  const drops: SingleLineDrop[] = [];
  for (const p of products) {
    const byPart = new Map<string, DosLine[]>();
    for (const line of p.lines)
      byPart.set(line[0], [...(byPart.get(line[0]) ?? []), line]);
    const kept: DosLine[] = [];
    for (const [part, lines] of byPart) {
      if (repeatable.has(part) || lines.length === 1) {
        kept.push(...lines);
        continue;
      }
      merged++;
      const counts = usage.get(`${p.model}|${part}`)!;
      const best = lines.reduce((a, b) =>
        (counts.get(b[1]) ?? 0) > (counts.get(a[1]) ?? 0) ? b : a,
      );
      kept.push(best);
      const dropped = [...new Set(lines.map((l) => l[1]))].filter(
        (m) => m !== best[1],
      );
      if (dropped.length)
        drops.push({
          oldCode: p.oldCode,
          name: p.name,
          part,
          kept: best[1],
          dropped,
        });
    }
    p.lines = kept;
  }
  return { merged, drops };
}
