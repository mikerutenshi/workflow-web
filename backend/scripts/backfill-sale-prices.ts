/**
 * Fills price and discounts on sale lines saved before sales stored them.
 * Each line gets what the sale form shows today for that store and shoe:
 * the store's current discounts, and the group MSRP through the store's
 * current price formula (priceForInvProduct, the same code that prices new
 * sales). Lines already priced are skipped, so it is safe to run again.
 *
 * Old lines are recognized by discounts IS NULL: the column was added
 * without a default, and every sale saved since always gets an array.
 *
 * Development:
 *   npm run sale:backfill-prices                  dry run + report
 *   npm run sale:backfill-prices -- --apply       write
 *   ... --report <file.csv>                       (default sale-prices-report.csv)
 *
 * Production (the backend image contains this file compiled to
 * /app/scripts/backfill-sale-prices.js), after deploying the backend with
 * the add_sale_item_price migration and before anyone changes MSRPs,
 * formulas or store discounts:
 *   1. Dry run:  docker exec backend node --env-file=.env scripts/backfill-sale-prices.js --report sale-prices-report.csv
 *                docker cp backend:/app/sale-prices-report.csv .   (read it)
 *   2. Back up:  docker exec postgres pg_dump -U <user> -Fc <db> > before-sale-prices.dump
 *   3. Apply:    docker exec backend node --env-file=.env scripts/backfill-sale-prices.js --apply
 *   4. Check:    run the dry run again; it should find 0 lines.
 */
import * as fs from 'fs';
import * as path from 'path';
import { PrismaPg } from '@prisma/adapter-pg';
import { Prisma, PrismaClient } from '../src/generated/prisma/client';
import { priceForInvProduct } from '../src/utils/price-formula.util';

const args = process.argv.slice(2);
const apply = args.includes('--apply');
const reportAt = args.indexOf('--report');
const reportFile = path.resolve(
  reportAt >= 0 && args[reportAt + 1]
    ? args[reportAt + 1]
    : 'sale-prices-report.csv',
);
if (!process.env.DATABASE_URL) {
  console.error(
    'DATABASE_URL is not set. In production run: node --env-file=.env scripts/backfill-sale-prices.js ...; in development use npm run sale:backfill-prices.',
  );
  process.exit(1);
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

const csv = (v: unknown) => {
  const s = v == null ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

function net(price: number, discounts: Prisma.Decimal[]): number {
  return discounts.reduce((p, d) => p - d.toNumber() * p, price);
}

async function main() {
  const ids = (
    await prisma.$queryRaw<{ id: number }[]>`
      SELECT id FROM "SaleItem" WHERE discounts IS NULL ORDER BY id`
  ).map((r) => r.id);

  const lines = await prisma.saleItem.findMany({
    where: { id: { in: ids } },
    include: {
      sale: { select: { saleNo: true, date: true } },
      saleItemSizes: { select: { quantity: true } },
      invProduct: {
        include: {
          product: { include: { productGroup: true } },
          inventory: { include: { priceFormula: true } },
        },
      },
    },
    orderBy: { id: 'asc' },
  });

  const rows = lines.map((line) => {
    const { invProduct } = line;
    const price = priceForInvProduct(invProduct, invProduct.inventory);
    const pairs = line.saleItemSizes.reduce((n, s) => n + s.quantity, 0);
    const lineNet =
      price == null
        ? null
        : Math.round(pairs * net(price, invProduct.discounts));
    return {
      id: line.id,
      saleNo: line.sale.saleNo,
      date: line.sale.date.toISOString().slice(0, 10),
      store: invProduct.inventory.name,
      sku: invProduct.product.sku,
      pairs,
      price,
      discounts: invProduct.discounts,
      lineNet,
    };
  });

  fs.writeFileSync(
    reportFile,
    [
      'saleItemId,saleNo,date,store,sku,pairs,price,discounts,net',
      ...rows.map((r) =>
        [
          r.id,
          r.saleNo,
          r.date,
          r.store,
          r.sku,
          r.pairs,
          r.price,
          r.discounts.map((d) => d.toFixed(4)).join(' + '),
          r.lineNet,
        ]
          .map(csv)
          .join(','),
      ),
    ].join('\n') + '\n',
  );

  const noPrice = rows.filter((r) => r.price == null);
  const total = rows.reduce((n, r) => n + (r.lineNet ?? 0), 0);
  console.log(`Sale lines without a stored price: ${rows.length}`);
  console.log(
    `  priced from today's MSRP and formulas: ${rows.length - noPrice.length}`,
  );
  console.log(`  left without a price (group has no MSRP): ${noPrice.length}`);
  for (const r of noPrice) console.log(`    ${r.saleNo} ${r.sku}`);
  console.log(`  total net value: Rp ${total.toLocaleString('en-US')}`);
  console.log(`Report: ${reportFile}`);

  if (!apply) {
    console.log('Dry run: nothing written. Add --apply to write.');
    return;
  }

  await prisma.$transaction(
    async (tx) => {
      for (const r of rows) {
        await tx.saleItem.update({
          where: { id: r.id },
          data: { price: r.price, discounts: r.discounts },
        });
      }
    },
    { timeout: 120_000 },
  );
  console.log(`Applied: ${rows.length} sale lines priced.`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
