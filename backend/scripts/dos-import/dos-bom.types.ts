/**
 * File format shared by dos-extract.ts (writes it from the old DOS program's
 * dBase files) and dos-ingest.ts (loads it into a database). The file holds no
 * database ids, so the same file can be ingested into dev, staging or
 * production.
 *
 * Materials are referenced by name (names are unique). Parts are referenced by
 * name too and must exist in the database. Quantities are per pair, in the
 * material's own unit.
 */

export const DOS_BOM_FORMAT = 'workflow-dos-bom';
// v3: one material list (all kinds) and generic BOM lines.
// v4: perSize → isPerSize; one line per non-repeatable part per product.
// v5: Indonesian workshop part names.
export const DOS_BOM_VERSION = 5;

// Part names as seeded in the add_materials migration (Settings → Parts).
// The import refers to parts by these names, so keep them in sync.
export const PART = {
  upperPrimary: 'Upper Utama', // Upper Primary
  upperCombination: 'Upper Kombinasi', // Upper Combination
  lining: 'Lapis', // Lining
  padding: 'Busa', // Padding
  heelCounter: 'Penguat Tumit', // Heel Counter
  toePuff: 'Penguat Ujung', // Toe Puff
  sockLiner: 'Sock', // Sock Liner
  insoleBoard: 'Insole Board', // Insole Board
  outsole: 'Sol', // Outsole
  heel: 'Hak', // Heel
  last: 'Last', // Shoe Last
  shank: 'Tamsin', // Shank
  eyelets: 'Mata Itik', // Eyelets
  hook: 'Kait', // Hook
  buckle: 'Gesper', // Buckle
  laces: 'Tali Sepatu', // Laces
  elastic: 'Elastis', // Elastic
  velcro: 'Velcro', // Velcro
  zipper: 'Seleting', // Zipper
  label: 'Label', // Label
  logo: 'Logo', // Logo
  shoeBox: 'Dus', // Shoe Box
  thread: 'Benang', // Thread
  packing: 'Packing', // Packing
  accessory: 'Aksesoris', // Accessory
} as const;

// Parts a shoe group may list more than once (Part.isRepeatable, as seeded).
// Every other part gets one line per product.
export const REPEATABLE_PARTS = new Set<string>([
  PART.upperCombination,
  PART.lining,
  PART.padding,
  PART.buckle, // right + left (KN / KR) are separate materials
  PART.label,
  PART.logo,
  PART.shoeBox, // e.g. a carton slip next to the box
  PART.thread,
  PART.packing,
  PART.accessory,
]);

export const DOS_UNITS = [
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
export type DosUnit = (typeof DOS_UNITS)[number];

export interface DosMaterial {
  name: string;
  unit: DosUnit;
  /** Bought and used per shoe size (soles, heels, lasts, sized sock liners). */
  isPerSize: boolean;
  /** Part names it is used for, e.g. ["Upper Primary", "Upper Combination"]. */
  parts: string[];
  /** Codes (and, for merged size families, names) in the old program. */
  oldCodes: string[];
}

/** [part name, material name, quantity per pair in the material's unit] */
export type DosLine = [string, string, number];

export interface DosProduct {
  /** KODE_BRG in the old program. */
  oldCode: string;
  /** Name in the old program, e.g. "M 35401 BLACK". */
  name: string;
  /** Letters + number, e.g. "M35401"; matches a new SKU's part before "-". */
  model: string;
  /** Letters + number + color, uppercase alphanumerics, e.g. "M35401BLACK". */
  key: string;
  /** In part order; the position within a part gives the line number (#1, #2). */
  lines: DosLine[];
}

export interface DosBomFile {
  format: typeof DOS_BOM_FORMAT;
  version: typeof DOS_BOM_VERSION;
  extractedAt: string;
  source: string;
  materials: DosMaterial[];
  products: DosProduct[];
}

/** Throws a readable error if `data` isn't a complete, consistent file. */
export function validateDosBom(data: unknown): DosBomFile {
  const fail = (msg: string): never => {
    throw new Error(
      `Not a valid ${DOS_BOM_FORMAT} v${DOS_BOM_VERSION} file: ${msg}`,
    );
  };
  const f = data as DosBomFile;
  if (!f || typeof f !== 'object') fail('not a JSON object');
  if (f.format !== DOS_BOM_FORMAT) fail(`format is "${String(f.format)}"`);
  if (f.version !== DOS_BOM_VERSION) {
    fail(
      `version is ${String(f.version)}; re-run dos:extract to make a v${DOS_BOM_VERSION} file`,
    );
  }
  if (!Array.isArray(f.materials)) fail('materials missing');
  if (!Array.isArray(f.products)) fail('products missing');

  const materials = new Map<string, (typeof f.materials)[number]>();
  for (const m of f.materials) {
    if (!m.name || materials.has(m.name))
      fail(`material name missing or repeated: "${m.name}"`);
    if (!DOS_UNITS.includes(m.unit))
      fail(`material "${m.name}" has unit "${m.unit}"`);
    if (!Array.isArray(m.parts) || m.parts.length === 0)
      fail(`material "${m.name}" lists no parts`);
    if (m.isPerSize && m.unit !== 'PAIR')
      fail(`per-size material "${m.name}" must use PAIR`);
    materials.set(m.name, m);
  }
  for (const p of f.products) {
    if (!p.oldCode || !p.model || !p.key)
      fail(`product "${p.name}" lacks oldCode/model/key`);
    for (const [part, name, qty] of p.lines) {
      if (!part) fail(`product "${p.name}" has a line without a part`);
      if (!materials.has(name))
        fail(`product "${p.name}" uses unknown material "${name}"`);
      if (!(qty > 0))
        fail(`product "${p.name}" has quantity ${qty} for "${name}"`);
    }
  }
  return f;
}
