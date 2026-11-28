import { MaterialUnit } from '@/generated/prisma/client';

// Units within one dimension convert into each other; across dimensions they
// can't, so a BOM line and its material must share one. SET, ROLL, SHEET, BOX
// and CONE are packages of unknown size, each its own dimension.
export type UnitDimension =
  | 'area'
  | 'length'
  | 'count'
  | 'weight'
  | 'volume'
  | 'set'
  | 'roll'
  | 'sheet'
  | 'box'
  | 'cone';

const DIMENSION: Record<MaterialUnit, UnitDimension> = {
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

export function unitDimension(unit: MaterialUnit): UnitDimension {
  return DIMENSION[unit];
}

// Size of one unit in its dimension's base unit (cm², cm, piece, g, ml; the
// package units are their own base).
export const UNIT_IN_BASE: Record<MaterialUnit, number> = {
  CM2: 1,
  M2: 10_000,
  SQFT: 929.0304,
  CM: 1,
  M: 100,
  YARD: 91.44,
  PIECE: 1,
  PAIR: 2,
  SET: 1,
  G: 1,
  KG: 1_000,
  ML: 1,
  L: 1_000,
  ROLL: 1,
  SHEET: 1,
  BOX: 1,
  CONE: 1,
};
