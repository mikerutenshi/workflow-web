// A product group's BOM line is identified by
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

// Units of one dimension convert into each other; a BOM line and its material
// must share one. SET, ROLL, SHEET, BOX and CONE are each their own dimension.
const DIMENSION: Record<string, string> = {
  CM2: 'area',
  M2: 'area',
  SQFT: 'area',
  CM: 'length',
  M: 'length',
  YARD: 'length',
  PIECE: 'count',
  PAIR: 'count',
  SET: 'set',
  G: 'weight',
  KG: 'weight',
  ML: 'volume',
  L: 'volume',
  ROLL: 'roll',
  SHEET: 'sheet',
  BOX: 'box',
  CONE: 'cone',
};
export function unitDimension(unit: string): string {
  return DIMENSION[unit] ?? unit;
}

// Display order for unit selects, grouped by dimension.
export const MATERIAL_UNIT_ORDER = [
  'CM2',
  'M2',
  'SQFT',
  'CM',
  'M',
  'YARD',
  'PIECE',
  'PAIR',
  'SET',
  'G',
  'KG',
  'ML',
  'L',
  'ROLL',
  'SHEET',
  'BOX',
  'CONE',
] as const;
