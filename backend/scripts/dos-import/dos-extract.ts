/**
 * Reads the old DOS (Clipper) stock program's dBase files and writes one
 * portable file, dos-bom.json, with every material and each old product's
 * bill of materials. No database is touched; load the file with dos-ingest.ts.
 *
 *   npm run dos:extract -- <path to PROGRAM/STOK> [--out dos-bom.json] [--report dos-extract-report.csv]
 *
 * Rules applied here (everything that is specific to the old program):
 * - Every master material is exported (also those never used in a BOM, such
 *   as thread and packing), plus soles/heels (BAHANSOL) and one per shoe-last
 *   code ("Last <code>").
 * - Units map to the new units (KK → ft², METER → m, PCS → piece, PASANG →
 *   pair, LEMBAR → sheet...). "Pairs per <unit>" values and length values ≥ 1
 *   are flipped to "<unit> per pair". Tamzin (shank) is 2 pieces per pair,
 *   though the old program says cm.
 * - Parts: leather → Upper Primary (first, area before length, then largest
 *   quantity) / Upper Combination; LAPIS/LINING/AIRMESH → Lining; soles,
 *   heels, lasts → Outsole, Heel, Shoe Last; everything else by name pattern
 *   (DUS → Shoe Box, LABEL → Label, MI. → Eyelets...), otherwise Accessory.
 * - Materials without a type whose name starts with "K." are leathers.
 * - Size families (FULLSOCK <color> <size>, HALF INSOLE <range>) become one
 *   per-size material each.
 * - Names go from ALL CAPS to title case, keeping abbreviations. Materials
 *   whose names then match (ignoring case) are merged into one.
 */
import * as fs from 'fs';
import * as path from 'path';
import {
  DOS_BOM_FORMAT,
  DOS_BOM_VERSION,
  PART,
  REPEATABLE_PARTS,
  DosBomFile,
  DosLine,
  DosMaterial,
  DosProduct,
  DosUnit,
  validateDosBom,
} from './dos-bom.types';

// ---------------------------------------------------------------------------
// Arguments

const args = process.argv.slice(2);
const opt = (flag: string, fallback: string) => {
  const i = args.indexOf(flag);
  return path.resolve(i >= 0 && args[i + 1] ? args[i + 1] : fallback);
};
const outFile = opt('--out', 'dos-bom.json');
const reportFile = opt('--report', 'dos-extract-report.csv');
const stokDir = args.find(
  (a, i) => !a.startsWith('--') && !['--out', '--report'].includes(args[i - 1]),
);
if (!stokDir || !fs.existsSync(stokDir)) {
  console.error(
    'Usage: npm run dos:extract -- <path to PROGRAM/STOK> [--out dos-bom.json] [--report dos-extract-report.csv]',
  );
  process.exit(1);
}

// ---------------------------------------------------------------------------
// dBase III reader: fixed-width records after a header of 32-byte field
// descriptors. Deleted records start with '*'. Text is single-byte (latin1).

type Row = Record<string, string>;

function readDbf(name: string): Row[] {
  const file = fs
    .readdirSync(stokDir!)
    .find((f) => f.toUpperCase() === `${name}.DBF`);
  if (!file) throw new Error(`${name}.DBF not found in ${stokDir}`);
  const buf = fs.readFileSync(path.join(stokDir!, file));
  const count = buf.readUInt32LE(4);
  const headerLen = buf.readUInt16LE(8);
  const recordLen = buf.readUInt16LE(10);
  const fields: { name: string; len: number }[] = [];
  for (let o = 32; o < headerLen && buf[o] !== 0x0d; o += 32) {
    fields.push({
      name: buf.toString('latin1', o, o + 11).replace(/\0.*$/, ''),
      len: buf[o + 16],
    });
  }
  const rows: Row[] = [];
  for (let i = 0; i < count; i++) {
    const start = headerLen + i * recordLen;
    if (start >= buf.length || buf[start] === 0x2a) continue;
    let p = start + 1;
    const row: Row = {};
    for (const f of fields) {
      row[f.name] = buf.toString('latin1', p, p + f.len).trim();
      p += f.len;
    }
    rows.push(row);
  }
  return rows;
}

// ---------------------------------------------------------------------------
// Report

const issues: { kind: string; old: string; target: string; detail: string }[] =
  [];
function issue(kind: string, old: string, target: string, detail: string) {
  issues.push({ kind, old, target, detail });
}
function writeReport() {
  const cell = (s: string) => `"${String(s).replace(/"/g, '""')}"`;
  fs.writeFileSync(
    reportFile,
    [
      'kind,old,target,detail',
      ...issues.map((i) =>
        [i.kind, i.old, i.target, i.detail].map(cell).join(','),
      ),
    ].join('\n') + '\n',
  );
}

// ---------------------------------------------------------------------------
// Names

const alnum = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');
const nameKey = (s: string) => s.toUpperCase().replace(/\s+/g, ' ').trim();
const KEEP_UPPER = new Set(['PU', 'PVC', 'TPR', 'EVA', 'ISS']);

/** "K.MILL BLACK" → "K.Mill Black"; keeps PU, NBK, AD35, N.HTM+BS. */
function niceName(raw: string): string {
  return raw
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .map((word) =>
      word
        .split(/([./+\-()#&,"'])/)
        .map((part) => {
          if (!/[A-Za-z]/.test(part)) return part;
          const upper = part.toUpperCase();
          if (/\d/.test(part)) return upper;
          if (KEEP_UPPER.has(upper)) return upper;
          if (upper.length <= 3 && !/[AEIOU]/.test(upper)) return upper;
          return upper.charAt(0) + upper.slice(1).toLowerCase();
        })
        .join(''),
    )
    .join(' ');
}

// ---------------------------------------------------------------------------
// Units

// Old unit → new unit. `perPair` units hold "pairs per <unit>" and are flipped.
const OLD_UNITS: Record<string, { unit: DosUnit; perPair?: boolean }> = {
  KK: { unit: 'SQFT' },
  KAKI: { unit: 'SQFT' },
  KKL: { unit: 'SQFT' },
  METER: { unit: 'M' },
  MTR: { unit: 'M' },
  M: { unit: 'M' },
  YARD: { unit: 'YARD' },
  CM: { unit: 'CM' },
  'PS/MTR': { unit: 'M', perPair: true },
  'PSG/MTR': { unit: 'M', perPair: true },
  'PS/YARD': { unit: 'YARD', perPair: true },
  'PSG/YARD': { unit: 'YARD', perPair: true },
  'PS/LMBR': { unit: 'SHEET', perPair: true },
  PCS: { unit: 'PIECE' },
  PSC: { unit: 'PIECE' },
  BIJI: { unit: 'PIECE' },
  BH: { unit: 'PIECE' },
  PASANG: { unit: 'PAIR' },
  PSG: { unit: 'PAIR' },
  PS: { unit: 'PAIR' },
  PSNG: { unit: 'PAIR' },
  PP: { unit: 'PAIR' },
  PR: { unit: 'PAIR' },
  SET: { unit: 'SET' },
  KG: { unit: 'KG' },
  KILOGRAM: { unit: 'KG' },
  LITER: { unit: 'L' },
  ROLL: { unit: 'ROLL' },
  LEMBAR: { unit: 'SHEET' },
  DUS: { unit: 'BOX' },
  CONES: { unit: 'CONE' },
};
const isLength = (u: DosUnit) => u === 'CM' || u === 'M' || u === 'YARD';
const isArea = (u: DosUnit) => u === 'CM2' || u === 'M2' || u === 'SQFT';

// ---------------------------------------------------------------------------
// Classification: which part(s) a material is for

const LEATHER_TYPES = new Set(['101', '102']);
const LINING_TYPE = '204';
const PACKING_TYPE = '601';
const HEEL_TYPE = '302';
const UPPER_PARTS = [PART.upperPrimary, PART.upperCombination];
const STIFFENER_PARTS = [PART.heelCounter, PART.toePuff, PART.insoleBoard];
const NAME_PARTS: [RegExp, string][] = [
  [/^(DUS|CARTON|KARTON)\b/, PART.shoeBox],
  [/^LABEL\b/, PART.label],
  [/^LOGO\b/, PART.logo],
  [/^(TS[.\s]|TALI\b)/, PART.laces],
  [/^(MI[.\s]|EYELET)/, PART.eyelets],
  [/^GESPER\b/, PART.buckle],
  [/^KAIT\b|(^|[-\s.])HK\b/, PART.hook],
  [/^ELASTI[KC]\b/, PART.elastic],
  [/^(VELCRO|MAGIC ?TAPE)\b/, PART.velcro],
  [/^S(E)?LETING\b/, PART.zipper],
  [/^TAM[ZS]IN\b/, PART.shank],
  [/^BUSA\b|INSOL BUSA/, PART.padding],
  [/FULL ?SOCK|HALF INSOLE|CUP INSOLE/, PART.sockLiner],
  [/^BENANG\b/, PART.thread],
];
const isLiningName = (name: string) =>
  /LAPIS|LINING|LINNING|AIRMESH|BLACU/.test(name);
const isLeatherName = (name: string) => /^K[.\s]/.test(name);

type Group = 'upper' | 'lining' | 'other';
interface Classified {
  group: Group;
  parts: string[];
  /** Type used to pick a unit when the old unit is blank. */
  unitType: string;
}
const fallbacks: string[] = [];
function classify(raw: {
  name: string;
  type: string;
  table: string;
}): Classified {
  const name = raw.name.toUpperCase();
  // Lining by type (204) or by name, even when typed as leather.
  if (raw.type === LINING_TYPE || isLiningName(name))
    return { group: 'lining', parts: [PART.lining], unitType: LINING_TYPE };
  if (/TEXON|BONTEX/.test(name))
    return { group: 'other', parts: STIFFENER_PARTS, unitType: raw.type };
  const leather =
    LEATHER_TYPES.has(raw.type) ||
    isLeatherName(name) ||
    (!raw.type && raw.table === 'BHNUTAT');
  // A blank unit takes its own leather type's usual unit (microfiber → m).
  if (leather)
    return {
      group: 'upper',
      parts: UPPER_PARTS,
      unitType: LEATHER_TYPES.has(raw.type) ? raw.type : '101',
    };
  for (const [re, part] of NAME_PARTS) {
    if (re.test(name))
      return { group: 'other', parts: [part], unitType: raw.type };
  }
  if (raw.type === PACKING_TYPE)
    return { group: 'other', parts: [PART.packing], unitType: raw.type };
  fallbacks.push(raw.name);
  return { group: 'other', parts: [PART.accessory], unitType: raw.type };
}

// ---------------------------------------------------------------------------
// Old materials

interface OldMaterial {
  code: string;
  name: string;
  type: string;
  unit: string;
  table: string;
}
const MASTER_TABLES = ['BHNUTAT', 'BHNPBAT', 'BHNPBSL', 'BHNUTFN', 'BHNUTPK'];
const masters = new Map<string, OldMaterial>();
for (const t of MASTER_TABLES) {
  for (const r of readDbf(t)) {
    if (!r.KODE_BAHAN || masters.has(r.KODE_BAHAN)) continue;
    masters.set(r.KODE_BAHAN, {
      code: r.KODE_BAHAN,
      name: r.NAMA_BAHAN,
      type: r.KODE_JENIS,
      unit: r.SATUAN.toUpperCase(),
      table: t,
    });
  }
}
// The stock table only names codes the BOM uses but the masters lack.
const stockItems = new Map<string, OldMaterial>(
  readDbf('PERSEDBB').map((r) => [
    r.KODE_BAHAN,
    {
      code: r.KODE_BAHAN,
      name: r.NAMA_BAHAN,
      type: r.KODE_JENIS,
      unit: r.SATUAN.toUpperCase(),
      table: 'PERSEDBB',
    },
  ]),
);

// A blank unit takes the most common unit of the same material type.
const unitCounts = new Map<string, Map<string, number>>();
for (const m of masters.values()) {
  if (!m.unit) continue;
  const counts = unitCounts.get(m.type) ?? new Map<string, number>();
  counts.set(m.unit, (counts.get(m.unit) ?? 0) + 1);
  unitCounts.set(m.type, counts);
}
const typicalUnit = (type: string) =>
  [...(unitCounts.get(type) ?? new Map<string, number>()).entries()].sort(
    (a, b) => b[1] - a[1],
  )[0]?.[0] ?? '';

// Size families: "FULLSOCK ARMY 39" → "FULLSOCK ARMY"; "HALF INSOLE SIZE 38 - 39" → "HALF INSOLE".
function sizeFamily(name: string): { base: string; size: string } | undefined {
  const upper = name.toUpperCase().replace(/\s+/g, ' ').trim();
  const sock = /^(FULL ?SOCK .+?) (\d{2}(?: ?- ?\d{2})?)$/.exec(upper);
  if (sock)
    return { base: sock[1].replace('FULL SOCK', 'FULLSOCK'), size: sock[2] };
  if (/^HALF INSOLE\b/.test(upper)) {
    return {
      base: 'HALF INSOLE',
      size: upper.replace(/^HALF INSOLE ?(SIZE )?/, '') || '-',
    };
  }
  return undefined;
}

interface Entry {
  code: string;
  /** What oldCodes records: the code, plus the size for a size-family member. */
  label: string;
  name: string; // display name (after size-family merge)
  unit: DosUnit;
  perPair: boolean;
  isPerSize: boolean;
  group: Group;
  parts: string[];
}
const entries = new Map<string, Entry>(); // by old code
const sizeMerges = new Map<string, string[]>(); // family name → old "code name"
function toEntry(m: OldMaterial, source: string): Entry {
  const existing = entries.get(m.code);
  if (existing) return existing;
  const c = classify(m);
  const raw = m.unit || typicalUnit(c.unitType);
  let mapped = OLD_UNITS[raw];
  if (!mapped) {
    mapped = { unit: 'PIECE' };
    issue(
      'unit-approximated',
      m.code,
      m.name,
      `unit "${m.unit || 'blank'}" has no equivalent; counted in pieces`,
    );
  } else if (!m.unit) {
    issue('unit-assumed', m.code, m.name, `blank unit treated as ${raw}`);
  }
  if (!m.type && c.group !== 'other') {
    issue(
      'type-inferred',
      m.code,
      m.name,
      `no type in the old program; treated as ${c.group}`,
    );
  }
  if (source !== 'master')
    issue('material-from-stock-table', m.code, m.name, `named from ${source}`);
  let { unit, perPair } = { perPair: false, ...mapped };
  if (c.parts[0] === PART.shank) {
    // The old program says cm, but a shank is one piece per shoe: 2 per pair.
    if (unit !== 'PIECE')
      issue(
        'unit-corrected',
        m.code,
        m.name,
        `shank recorded in ${raw}; imported as pieces`,
      );
    unit = 'PIECE';
    perPair = false;
  }
  const family = sizeFamily(m.name);
  let name = niceName(m.name);
  let isPerSize = false;
  if (family) {
    name = niceName(family.base);
    isPerSize = true;
    unit = 'PAIR';
    const list = sizeMerges.get(name) ?? [];
    list.push(`${m.code} ${family.size}`);
    sizeMerges.set(name, list);
  }
  const entry: Entry = {
    code: m.code,
    label: family ? `${m.code} (${family.size})` : m.code,
    name,
    unit,
    perPair,
    isPerSize,
    group: c.group,
    parts: c.parts,
  };
  entries.set(m.code, entry);
  return entry;
}
for (const m of masters.values()) toEntry(m, 'master');

// Soles, heels and lasts: per size, one pair per pair.
const soles = new Map<string, Entry>();
for (const r of readDbf('BAHANSOL')) {
  if (!r.KODE_SOL || soles.has(r.KODE_SOL)) continue;
  const part = r.KODE_JENIS === HEEL_TYPE ? PART.heel : PART.outsole;
  soles.set(r.KODE_SOL, {
    code: r.KODE_SOL,
    label: r.KODE_SOL,
    name: niceName(r.NAMA_SOL || r.KODE_SOL),
    unit: 'PAIR',
    perPair: false,
    isPerSize: true,
    group: 'other',
    parts: [part],
  });
}
const lastKey = (text: string) => `LAST-${alnum(text)}`;
const standars = readDbf('STANDARS');
const lasts = new Map<string, Entry>();
for (const r of standars) {
  if (!r.SHOELAST || !alnum(r.SHOELAST)) continue;
  const key = lastKey(r.SHOELAST);
  if (!lasts.has(key)) {
    const code = r.SHOELAST.replace(/\s+/g, ' ').trim();
    lasts.set(key, {
      code,
      label: code,
      name: `Last ${code}`,
      unit: 'PAIR',
      perPair: false,
      isPerSize: true,
      group: 'other',
      parts: [PART.last],
    });
  }
}

// ---------------------------------------------------------------------------
// Old products and their BOM lines

interface RawLine {
  code: string;
  qty: number;
  entry: Entry;
}
const OLD_NAME = /^([A-Z]{0,2})\s*(\d{5}(?:ST)?)\s+(.+)$/;
const bomLines = new Map<string, RawLine[]>();
const missingCodes = new Map<string, number>();
let zeroQty = 0;
const flipped = new Map<string, { n: number; example: string }>();
for (const r of readDbf('STANDAR')) {
  if (!r.KODE_BAHAN) continue; // placeholder lines with no material
  let m = masters.get(r.KODE_BAHAN);
  let source = 'master';
  if (!m && stockItems.has(r.KODE_BAHAN)) {
    m = stockItems.get(r.KODE_BAHAN);
    source = 'PERSEDBB';
  }
  if (!m) {
    missingCodes.set(r.KODE_BAHAN, (missingCodes.get(r.KODE_BAHAN) ?? 0) + 1);
    continue;
  }
  const entry = toEntry(m, source);
  let qty = Number(r.QTY);
  if (!(qty > 0)) {
    zeroQty++;
    continue;
  }
  // "Pairs per unit" values, and length values ≥ 1, become "unit per pair".
  if (entry.perPair || (isLength(entry.unit) && qty >= 1)) {
    const f = flipped.get(entry.code) ?? {
      n: 0,
      example: `${qty} pairs per ${entry.unit} → ${(1 / qty).toFixed(4)} ${entry.unit} per pair`,
    };
    f.n++;
    flipped.set(entry.code, f);
    qty = 1 / qty;
  }
  const list = bomLines.get(r.KODE_BRG) ?? [];
  list.push({ code: entry.code, qty, entry });
  bomLines.set(r.KODE_BRG, list);
}
for (const [code, f] of flipped)
  issue(
    'qty-converted',
    code,
    entries.get(code)!.name,
    `${f.n} BOM line(s), e.g. ${f.example}`,
  );
for (const [code, n] of missingCodes)
  issue(
    'bom-material-missing',
    code,
    '',
    `${n} BOM line(s) use this code, but it is in no material list`,
  );
const missingSoles = new Map<string, number>();
for (const r of standars) {
  const list = bomLines.get(r.KODE_BRG) ?? [];
  if (r.KODE_SOL) {
    const sole = soles.get(r.KODE_SOL);
    if (sole) list.push({ code: sole.code, qty: 1, entry: sole });
    else missingSoles.set(r.KODE_SOL, (missingSoles.get(r.KODE_SOL) ?? 0) + 1);
  }
  if (r.SHOELAST && alnum(r.SHOELAST)) {
    const last = lasts.get(lastKey(r.SHOELAST))!;
    list.push({ code: last.code, qty: 1, entry: last });
  }
  bomLines.set(r.KODE_BRG, list);
}
for (const [code, n] of missingSoles)
  issue(
    'sole-missing',
    code,
    '',
    `${n} product(s) use this sole code, but BAHANSOL lacks it`,
  );
for (const [name, list] of sizeMerges)
  issue(
    'material-size-merged',
    list.join(' | '),
    name,
    `${list.length} size variant(s) → one per-size material`,
  );
for (const name of fallbacks)
  issue('part-fallback', '', name, 'no name pattern matched; part Accessory');

// ---------------------------------------------------------------------------
// One material per name (names are the identity in the new system).

const allEntries = [...entries.values(), ...soles.values(), ...lasts.values()];
const finalName = new Map<Entry, string>();
const materials = new Map<string, DosMaterial>();
{
  const byKey = new Map<string, Entry[]>();
  for (const e of allEntries)
    byKey.set(nameKey(e.name), [...(byKey.get(nameKey(e.name)) ?? []), e]);
  for (const list of byKey.values()) {
    // Only same unit + per-size can merge; others get a numbered suffix.
    const groups: Entry[][] = [];
    for (const e of list) {
      const g = groups.find(
        (x) => x[0].unit === e.unit && x[0].isPerSize === e.isPerSize,
      );
      if (g) g.push(e);
      else groups.push([e]);
    }
    groups.forEach((g, i) => {
      const name = i === 0 ? g[0].name : `${g[0].name} (${i + 1})`;
      const m: DosMaterial = {
        name,
        unit: g[0].unit,
        isPerSize: g[0].isPerSize,
        parts: [],
        oldCodes: [],
      };
      for (const e of g) {
        finalName.set(e, name);
        if (!m.oldCodes.includes(e.label)) m.oldCodes.push(e.label);
        for (const part of e.parts)
          if (!m.parts.includes(part)) m.parts.push(part);
      }
      materials.set(name, m);
      const codes = [...new Set(g.map((e) => e.code))];
      if (codes.length > 1 && !sizeMerges.has(name))
        issue(
          'material-merged',
          codes.join(' + '),
          name,
          'same name; one material',
        );
      if (i > 0)
        issue(
          'material-renamed',
          codes.join(' + '),
          name,
          'same name as another material with a different unit',
        );
    });
  }
}

// ---------------------------------------------------------------------------
// Products

const round4 = (n: number) => Math.round(n * 10000) / 10000;
const byAreaThenQty = (a: RawLine, b: RawLine) =>
  Number(!isArea(a.entry.unit)) - Number(!isArea(b.entry.unit)) ||
  Number(!isLength(a.entry.unit)) - Number(!isLength(b.entry.unit)) ||
  b.qty - a.qty ||
  a.code.localeCompare(b.code);

const products: DosProduct[] = [];
let unparsedNames = 0;
for (const r of readDbf('BARANG')) {
  const raw = bomLines.get(r.KODE_BRG);
  if (!raw || raw.length === 0) continue;
  const m = OLD_NAME.exec(r.NAMA_BRG);
  if (!m) {
    unparsedNames++;
    continue;
  }
  const lines: DosLine[] = [];
  const push = (part: string, l: RawLine) =>
    lines.push([part, finalName.get(l.entry)!, round4(l.qty)]);
  const upper = raw
    .filter((l) => l.entry.group === 'upper')
    .sort(byAreaThenQty);
  upper.forEach((l, i) =>
    push(i === 0 ? PART.upperPrimary : PART.upperCombination, l),
  );
  raw
    .filter((l) => l.entry.group === 'lining')
    .sort(byAreaThenQty)
    .forEach((l) => push(PART.lining, l));
  const others = raw.filter((l) => l.entry.group === 'other');
  for (const part of [...new Set(others.map((l) => l.entry.parts[0]))]) {
    others
      .filter((l) => l.entry.parts[0] === part)
      .sort((a, b) => b.qty - a.qty || a.code.localeCompare(b.code))
      .forEach((l) => push(part, l));
  }
  products.push({
    oldCode: r.KODE_BRG,
    name: r.NAMA_BRG.replace(/\s+/g, ' '),
    model: alnum(m[1] + m[2]),
    key: alnum(m[1] + m[2] + m[3]),
    lines,
  });
}
// One line per non-repeatable part. The old data repeats some (STANDARS has
// double rows for 142 products, a sole may sit in both STANDAR and STANDARS,
// and FULLSOCK sizes were separate lines). Identical lines merge; when they
// differ, keep the material the model's other colorways use most (ties: the
// first line) and report the dropped ones.
let singleMerged = 0;
{
  const usage = new Map<string, Map<string, number>>(); // model|part → material → products
  for (const p of products) {
    const seen = new Set<string>();
    for (const [part, material] of p.lines) {
      if (REPEATABLE_PARTS.has(part)) continue;
      if (seen.has(`${part}|${material}`)) continue; // count each product once
      seen.add(`${part}|${material}`);
      const key = `${p.model}|${part}`;
      const counts = usage.get(key) ?? new Map<string, number>();
      counts.set(material, (counts.get(material) ?? 0) + 1);
      usage.set(key, counts);
    }
  }
  for (const p of products) {
    const byPart = new Map<string, DosLine[]>();
    for (const line of p.lines)
      byPart.set(line[0], [...(byPart.get(line[0]) ?? []), line]);
    const kept: DosLine[] = [];
    for (const [part, lines] of byPart) {
      if (REPEATABLE_PARTS.has(part) || lines.length === 1) {
        kept.push(...lines);
        continue;
      }
      singleMerged++;
      const counts = usage.get(`${p.model}|${part}`)!;
      const best = lines.reduce((a, b) =>
        (counts.get(b[1]) ?? 0) > (counts.get(a[1]) ?? 0) ? b : a,
      );
      kept.push(best);
      const dropped = [...new Set(lines.map((l) => l[1]))].filter(
        (m) => m !== best[1],
      );
      if (dropped.length)
        issue(
          'single-line-alternatives',
          p.oldCode,
          `${p.name} ${part}`,
          `kept ${best[1]}; dropped ${dropped.join(', ')}`,
        );
    }
    p.lines = kept;
  }
}

if (unparsedNames) {
  issue(
    'product-name-unparsed',
    '',
    '',
    `${unparsedNames} old product(s) with a BOM have a name that isn't "<letters> <5 digits> <color>"; they can't be matched and are left out`,
  );
}

// ---------------------------------------------------------------------------
// Write: one material / product per line so the file diffs and greps well.

const file: DosBomFile = {
  format: DOS_BOM_FORMAT,
  version: DOS_BOM_VERSION,
  extractedAt: new Date().toISOString(),
  source:
    path.basename(path.resolve(stokDir!, '..')) + '/' + path.basename(stokDir!),
  materials: [...materials.values()].sort((a, b) =>
    a.name.localeCompare(b.name),
  ),
  products,
};
validateDosBom(file);
const list = (items: unknown[]) =>
  `[\n${items.map((i) => `    ${JSON.stringify(i)}`).join(',\n')}\n  ]`;
const text = [
  '{',
  `  "format": ${JSON.stringify(file.format)},`,
  `  "version": ${file.version},`,
  `  "extractedAt": ${JSON.stringify(file.extractedAt)},`,
  `  "source": ${JSON.stringify(file.source)},`,
  `  "materials": ${list(file.materials)},`,
  `  "products": ${list(file.products)}`,
  '}',
  '',
].join('\n');
validateDosBom(JSON.parse(text));
fs.writeFileSync(outFile, text);
writeReport();

const kinds = new Map<string, number>();
for (const i of issues) kinds.set(i.kind, (kinds.get(i.kind) ?? 0) + 1);
const partCount = new Map<string, number>();
for (const p of products)
  for (const [part] of p.lines)
    partCount.set(part, (partCount.get(part) ?? 0) + 1);
console.log(`
DOS extract → ${outFile} (${(text.length / 1048576).toFixed(1)} MB)
  Materials ............. ${file.materials.length} (${file.materials.filter((m) => m.isPerSize).length} per size)
  Old products with BOM . ${products.length}
  BOM lines ............. ${[...partCount.values()].reduce((a, b) => a + b, 0)} (${zeroQty} zero-qty skipped, ${[...missingCodes.values()].reduce((a, b) => a + b, 0)} missing material)
  Lines by part ......... ${[...partCount.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([p, n]) => `${p} ${n}`)
    .join(', ')}
  Single-line merges .... ${singleMerged} (product, part) with 2+ lines collapsed to one
  Report (${issues.length} rows) .. ${reportFile}
${[...kinds.entries()]
  .sort()
  .map(([k, n]) => `    ${k}: ${n}`)
  .join('\n')}`);
