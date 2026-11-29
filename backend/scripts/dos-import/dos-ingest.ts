/**
 * Loads a dos-bom.json file (made by dos-extract.ts from the old DOS program)
 * into the database: materials (with the parts they are used for), product
 * group BOM lines and each product's material per line. Runs once, on an
 * empty material table.
 *
 * Development:
 *   npm run dos:ingest -- dos-bom.json                    dry run + report
 *   npm run dos:ingest -- dos-bom.json --apply            write
 *   ... --report <file.csv>   ... --explain <MODEL, e.g. M35401>
 *
 * Production (the backend image contains this file compiled to
 * /app/scripts/dos-import/dos-ingest.js; the database is only reachable from inside):
 *   1. Deploy the backend image that includes the materials migration.
 *   2. On your machine: npm run dos:extract -- <path to PROGRAM/STOK> --out dos-bom.json
 *   3. Copy it in:  scp dos-bom.json <server>:  then
 *                   docker cp dos-bom.json backend:/app/dos-bom.json
 *   4. Dry run:     docker exec backend node --env-file=.env scripts/dos-import/dos-ingest.js dos-bom.json --report dos-ingest-report.csv
 *                   docker cp backend:/app/dos-ingest-report.csv .   (read it)
 *   5. Back up:     docker exec postgres pg_dump -U <user> -Fc <db> > before-dos-ingest.dump
 *   6. Apply:       docker exec backend node --env-file=.env scripts/dos-import/dos-ingest.js dos-bom.json --apply
 *
 * Rules (database side):
 * - A group's BOM comes from all old colorways of its models (letter + number
 *   of each SKU). A line (part, #n) exists when any colorway has one; its unit
 *   is the most common among those colorways (ties: area, then length), and
 *   its quantity the most common in that unit (ties: the larger). Lengths
 *   under 1 m or yd are stored in cm to keep precision (2 decimals).
 * - Product choices only for products whose SKU matches an old product name
 *   exactly ("M 35401 BLACK" = "M35401-Black"), using the most complete old
 *   record when a name repeats, and only with a material of the same
 *   dimension as the line.
 * - Groups that already have BOM lines are left alone.
 */
import { PrismaPg } from '@prisma/adapter-pg';
import * as fs from 'fs';
import * as path from 'path';
import { MaterialUnit, PrismaClient } from '../../src/generated/prisma/client';
import {
  unitDimension,
  UNIT_IN_BASE,
} from '../../src/utils/material-unit.util';
import { DosProduct, validateDosBom } from './dos-bom.types';

// ---------------------------------------------------------------------------
// Arguments and input

const args = process.argv.slice(2);
const apply = args.includes('--apply');
const opt = (flag: string) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : undefined;
};
const reportFile = path.resolve(opt('--report') ?? 'dos-ingest-report.csv');
const explain = (opt('--explain') ?? '')
  .toUpperCase()
  .replace(/[^A-Z0-9]/g, '');
const inputFile = args.find(
  (a, i) =>
    !a.startsWith('--') && !['--report', '--explain'].includes(args[i - 1]),
);
if (!inputFile || !fs.existsSync(inputFile)) {
  console.error(
    'Usage: dos-ingest <dos-bom.json> [--apply] [--report <file.csv>] [--explain <MODEL>]',
  );
  process.exit(1);
}
if (!process.env.DATABASE_URL) {
  console.error(
    'DATABASE_URL is not set. In production run: node --env-file=.env scripts/dos-import/dos-ingest.js ...; in development use npm run dos:ingest.',
  );
  process.exit(1);
}
const file = validateDosBom(JSON.parse(fs.readFileSync(inputFile, 'utf8')));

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
// Old data from the file

const unitOf = new Map(
  file.materials.map((m) => [m.name, m.unit as MaterialUnit]),
);
const norm = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');

const byModel = new Map<string, DosProduct[]>();
const recordsByKey = new Map<string, DosProduct[]>();
const numbers = new Set<string>();
for (const p of file.products) {
  byModel.set(p.model, [...(byModel.get(p.model) ?? []), p]);
  recordsByKey.set(p.key, [...(recordsByKey.get(p.key) ?? []), p]);
  numbers.add(p.model.replace(/^[A-Z]+/, ''));
}
// The old program repeats some product names (re-entered later under a new
// code, often with only part of the BOM). For a product's own choices the
// records are combined part by part; where both have a part, the newer
// (higher) code wins.
const byKey = new Map<string, DosProduct>();
for (const [key, records] of recordsByKey) {
  const newestFirst = [...records].sort((a, b) =>
    b.oldCode.localeCompare(a.oldCode),
  );
  const lines: DosProduct['lines'] = [];
  const taken = new Set<string>();
  for (const r of newestFirst) {
    const parts = new Set(r.lines.map(([part]) => part));
    for (const part of parts) {
      if (taken.has(part)) continue;
      taken.add(part);
      lines.push(...r.lines.filter(([p]) => p === part));
    }
  }
  byKey.set(key, { ...newestFirst[0], lines });
}

// A product's lines grouped by part, in file order (position = line number).
function linesByPart(p: DosProduct): Map<string, [string, number][]> {
  const out = new Map<string, [string, number][]>();
  for (const [part, material, qty] of p.lines) {
    out.set(part, [...(out.get(part) ?? []), [material, qty]]);
  }
  return out;
}

// Quantity as stored: 2 decimals; lengths under 1 m / yd go to cm for precision.
function quantityOf(
  unit: MaterialUnit,
  qty: number,
): { unit: MaterialUnit; quantity: string } {
  if ((unit === MaterialUnit.M || unit === MaterialUnit.YARD) && qty < 1) {
    return {
      unit: MaterialUnit.CM,
      quantity: ((qty * UNIT_IN_BASE[unit]) / UNIT_IN_BASE.CM).toFixed(2),
    };
  }
  return { unit, quantity: (Math.round(qty * 100) / 100).toFixed(2) };
}

// Unit tie-break: area, then length, then the rest.
const unitWeight = (u: MaterialUnit) =>
  unitDimension(u) === 'area' ? 2 : unitDimension(u) === 'length' ? 1 : 0;

// Most frequent value; ties go to the higher `weight`, then alphabetical.
function mostCommon<T>(
  values: T[],
  key: (v: T) => string,
  weight: (v: T) => number = () => 0,
) {
  const counts = new Map<string, { v: T; n: number }>();
  for (const v of values) {
    const c = counts.get(key(v));
    if (c) c.n++;
    else counts.set(key(v), { v, n: 1 });
  }
  const sorted = [...counts.values()].sort(
    (a, b) =>
      b.n - a.n ||
      weight(b.v) - weight(a.v) ||
      key(a.v).localeCompare(key(b.v)),
  );
  return { winner: sorted[0]?.v, variants: sorted };
}

// ---------------------------------------------------------------------------
// Plan against the database, then (with --apply) write it.

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

async function main() {
  const parts = await prisma.part.findMany();
  const partId = (name: string) => {
    const p = parts.find((x) => x.name === name);
    if (!p)
      throw new Error(
        `Part "${name}" not found. The ingest needs it; restore or rename it in Settings → Parts.`,
      );
    return p.id;
  };
  // Every part the file names must exist before anything is written.
  const partNames = new Set<string>();
  for (const m of file.materials) m.parts.forEach((x) => partNames.add(x));
  for (const p of file.products) p.lines.forEach(([x]) => partNames.add(x));
  const partOrder = new Map(parts.map((p) => [p.name, p.order]));
  // A non-repeatable part gets one line per group, whatever the old data says.
  const repeatable = new Set(
    parts.filter((p) => p.isRepeatable).map((p) => p.name),
  );
  for (const name of partNames) partId(name);

  const groups = await prisma.productGroup.findMany({
    select: {
      id: true,
      skuNumeric: true,
      products: { select: { id: true, sku: true } },
      _count: { select: { bomLines: true } },
    },
    orderBy: { skuNumeric: 'asc' },
  });

  type Line = {
    productGroupId: number;
    partId: number;
    order: number;
    quantity: string;
    unit: MaterialUnit;
  };
  const bomLines: Line[] = [];
  const choices: {
    productId: number;
    productGroupId: number;
    partId: number;
    order: number;
    material: string;
  }[] = [];
  let groupsFilled = 0;
  let productsWithChoices = 0;
  let conflicts = 0;

  for (const g of groups) {
    const models = [
      ...new Set(g.products.map((p) => norm(p.sku.split('-')[0]))),
    ];
    // A group with BOM lines is never written to; --explain still shows what
    // the file would give it.
    const hasBom = g._count.bomLines > 0;
    const explaining = !!explain && models.includes(explain);
    if (hasBom) {
      issue(
        'group-skipped-has-bom',
        g.skuNumeric,
        '',
        'already has BOM lines; left unchanged',
      );
      if (!explaining) continue;
    }
    const colorways = models.flatMap((m) => byModel.get(m) ?? []);
    if (colorways.length === 0) {
      const numberOnly = numbers.has(g.skuNumeric);
      issue(
        numberOnly ? 'group-number-only-match' : 'group-no-old-bom',
        g.skuNumeric,
        models.join(' '),
        numberOnly
          ? 'the old program has this number only with another letter; not used'
          : 'no old product of these models has a BOM',
      );
      continue;
    }

    // One line per (part, position) that any colorway has.
    const perColorway = colorways.map(linesByPart);
    const groupParts = [
      ...new Set(perColorway.flatMap((m) => [...m.keys()])),
    ].sort((a, b) => (partOrder.get(a) ?? 0) - (partOrder.get(b) ?? 0));
    const groupLines: Line[] = [];
    const lineUnits = new Map<string, MaterialUnit[]>();
    for (const part of groupParts) {
      const lists = perColorway
        .map((m) => m.get(part) ?? [])
        .filter((l) => l.length > 0);
      const most = Math.max(0, ...lists.map((l) => l.length));
      const count = repeatable.has(part) ? most : Math.min(most, 1);
      if (most > count) {
        issue(
          'single-line-capped',
          models.join(' '),
          `${g.skuNumeric} ${part}`,
          `a colorway has ${most} lines of this non-repeatable part; kept one`,
        );
      }
      const units: MaterialUnit[] = [];
      for (let i = 0; i < count; i++) {
        const values = lists
          .filter((l) => l.length > i)
          .map((l) => quantityOf(unitOf.get(l[i][0])!, l[i][1]));
        const unit = mostCommon(
          values,
          (v) => v.unit,
          (v) => unitWeight(v.unit),
        ).winner!.unit;
        const { winner, variants } = mostCommon(
          values.filter((v) => v.unit === unit),
          (v) => v.quantity,
          (v) => Number(v.quantity),
        );
        const all = mostCommon(
          values,
          (v) => `${v.quantity} ${v.unit}`,
        ).variants;
        if (all.length > 1) {
          conflicts++;
          issue(
            'usage-conflict',
            models.join(' '),
            `${g.skuNumeric} ${part} #${i + 1}`,
            `used ${winner!.quantity} ${unit} (${variants[0].n} colorways); all: ${all.map((v) => `${v.v.quantity} ${v.v.unit} (${v.n})`).join(', ')}`,
          );
        }
        groupLines.push({
          productGroupId: g.id,
          partId: partId(part),
          order: i + 1,
          quantity: winner!.quantity,
          unit,
        });
        units.push(unit);
      }
      lineUnits.set(part, units);
    }

    if (explaining) {
      console.log(
        `\n--explain ${explain}: group ${g.skuNumeric}, old colorways with a BOM:`,
      );
      for (const p of colorways) {
        console.log(`  ${p.name}`);
        for (const [part, list] of linesByPart(p)) {
          console.log(
            `      ${part.padEnd(18)} ${list.map(([m, q]) => `${m}=${q} ${unitOf.get(m)}`).join(' + ')}`,
          );
        }
      }
      const partName = (id: number) => parts.find((x) => x.id === id)?.name;
      console.log(
        `  → lines: ${groupLines.map((l) => `${partName(l.partId)} #${l.order} ${l.quantity} ${l.unit}`).join(', ') || 'none'}`,
      );
    }
    if (hasBom) continue;
    if (groupLines.length === 0) {
      issue(
        'group-no-usable-lines',
        g.skuNumeric,
        models.join(' '),
        'old BOM has no usable lines',
      );
      continue;
    }
    bomLines.push(...groupLines);
    groupsFilled++;

    for (const product of g.products) {
      const old = byKey.get(norm(product.sku));
      if (!old) {
        issue(
          'product-no-exact-match',
          '',
          product.sku,
          'no old product with exactly this model and color',
        );
        continue;
      }
      let any = false;
      for (const [part, list] of linesByPart(old)) {
        list.forEach(([material], i) => {
          const lineUnit = lineUnits.get(part)?.[i];
          if (!lineUnit) {
            issue(
              'choice-extra-line',
              old.name,
              product.sku,
              `${part} #${i + 1} (${material}) has no line in the group`,
            );
            return;
          }
          if (
            unitDimension(unitOf.get(material)!) !== unitDimension(lineUnit)
          ) {
            issue(
              'choice-unit-mismatch',
              old.name,
              product.sku,
              `${part} #${i + 1}: ${material} is in ${unitOf.get(material)}, the line in ${lineUnit}`,
            );
            return;
          }
          choices.push({
            productId: product.id,
            productGroupId: g.id,
            partId: partId(part),
            order: i + 1,
            material,
          });
          any = true;
        });
      }
      if (any) productsWithChoices++;
    }
  }

  writeReport();
  const kinds = new Map<string, number>();
  for (const i of issues) kinds.set(i.kind, (kinds.get(i.kind) ?? 0) + 1);
  const linesPerPart = new Map<string, number>();
  for (const l of bomLines) {
    const name = parts.find((x) => x.id === l.partId)!.name;
    linesPerPart.set(name, (linesPerPart.get(name) ?? 0) + 1);
  }
  console.log(`
DOS ingest ${apply ? '(APPLY)' : '(dry run, nothing written)'} from ${path.basename(inputFile!)} (extracted ${file.extractedAt})
  Materials .................... ${file.materials.length} (${file.materials.filter((m) => m.isPerSize).length} per size)
  Product groups filled ........ ${groupsFilled} of ${groups.length} (${conflicts} usage conflicts resolved by majority)
  BOM lines .................... ${bomLines.length}: ${[
    ...linesPerPart.entries(),
  ]
    .sort((a, b) => b[1] - a[1])
    .map(([p, n]) => `${p} ${n}`)
    .join(', ')}
  Products with choices ........ ${productsWithChoices} (${choices.length} choices)
  Report (${issues.length} rows) .... ${reportFile}
${[...kinds.entries()]
  .sort()
  .map(([k, n]) => `    ${k}: ${n}`)
  .join('\n')}`);

  if (!apply) return;

  const existing = await prisma.material.count();
  if (existing > 0) {
    throw new Error(
      `Refusing to ingest: ${existing} material(s) already exist. This import is meant to run once, on an empty material table.`,
    );
  }

  await prisma.$transaction(
    async (tx) => {
      await tx.material.createMany({
        data: file.materials.map((m) => ({
          name: m.name,
          unit: m.unit as MaterialUnit,
          isPerSize: m.isPerSize,
          pricePerUnit: null,
        })),
      });
      const ids = new Map(
        (await tx.material.findMany({ select: { id: true, name: true } })).map(
          (m) => [m.name, m.id],
        ),
      );
      await tx.materialToPart.createMany({
        data: file.materials.flatMap((m) =>
          m.parts.map((part) => ({
            materialId: ids.get(m.name)!,
            partId: partId(part),
          })),
        ),
      });
      await tx.partToProductGroup.createMany({ data: bomLines });
      await tx.materialToProduct.createMany({
        data: choices.map(({ material, ...c }) => ({
          ...c,
          materialId: ids.get(material)!,
        })),
      });
    },
    { timeout: 10 * 60 * 1000, maxWait: 30 * 1000 },
  );
  console.log('\nIngest written.');
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error(e instanceof Error ? e.message : e);
    await prisma.$disconnect();
    process.exit(1);
  });
