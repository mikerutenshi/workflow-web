/**
 * Loads dos-customers.json (made by dos-extract.ts from the old DOS program)
 * into the database: one Customer per entry, plus a price formula carrying
 * the old discount where there was one. Runs once, on an empty customer table.
 * The file holds personal data: never commit it, delete it after the import.
 *
 * Development:
 *   npm run dos:ingest-customers -- dos-customers.json            dry run + report
 *   npm run dos:ingest-customers -- dos-customers.json --apply    write
 *   ... --report <file.csv>
 *
 * Production (the backend image contains this file compiled to
 * /app/scripts/dos-import/dos-ingest-customers.js):
 *   1. Deploy the backend image that includes the customers migration.
 *   2. On your machine: npm run dos:extract -- <path to PROGRAM/STOK>
 *      (writes dos-bom.json and dos-customers.json)
 *   3. Copy it in:  scp dos-customers.json <server>:  then
 *                   docker cp dos-customers.json backend:/app/dos-customers.json
 *   4. Dry run:     docker exec backend node --env-file=.env scripts/dos-import/dos-ingest-customers.js dos-customers.json --report dos-customers-report.csv
 *                   docker cp backend:/app/dos-customers-report.csv .   (read it)
 *   5. Back up:     docker exec postgres pg_dump -U <user> -Fc <db> > before-dos-customers.dump
 *   6. Apply:       docker exec backend node --env-file=.env scripts/dos-import/dos-ingest-customers.js dos-customers.json --apply
 *   7. Clean up:    docker exec backend rm /app/dos-customers.json /app/dos-customers-report.csv
 *                   and delete both files from the server and your machine.
 *
 * The customers are recorded as created by the first superuser (clearance 0).
 */
import * as fs from 'fs';
import * as path from 'path';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../src/generated/prisma/client';
import { validateDosCustomers } from './dos-customers';

const args = process.argv.slice(2);
const apply = args.includes('--apply');
const reportAt = args.indexOf('--report');
const reportFile = path.resolve(
  reportAt >= 0 && args[reportAt + 1]
    ? args[reportAt + 1]
    : 'dos-customers-report.csv',
);
const inputFile = args.find(
  (a, i) => !a.startsWith('--') && args[i - 1] !== '--report',
);
if (!inputFile || !fs.existsSync(inputFile)) {
  console.error(
    'Usage: dos-ingest-customers <dos-customers.json> [--apply] [--report <file.csv>]',
  );
  process.exit(1);
}
if (!process.env.DATABASE_URL) {
  console.error(
    'DATABASE_URL is not set. In production run: node --env-file=.env scripts/dos-import/dos-ingest-customers.js ...; in development use npm run dos:ingest-customers.',
  );
  process.exit(1);
}
const file = validateDosCustomers(
  JSON.parse(fs.readFileSync(inputFile, 'utf8')),
);

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

// One row per customer, old code next to the new name, so anything that
// looks wrong in the app can be traced back to the old program.
function writeReport() {
  const cell = (s: unknown) => `"${String(s ?? '').replace(/"/g, '""')}"`;
  fs.writeFileSync(
    reportFile,
    [
      'old codes,name,address,city,town,phone,discount,note',
      ...file.customers.map((c) =>
        [
          c.oldCodes.join(' '),
          c.name,
          c.address,
          c.city,
          c.town,
          c.phone,
          c.discount,
          c.note,
        ]
          .map(cell)
          .join(','),
      ),
    ].join('\n') + '\n',
  );
}

async function main() {
  const withCity = file.customers.filter((c) => c.city).length;
  const discounted = file.customers.filter((c) => c.discount);
  writeReport();
  console.log(`
DOS customers ${apply ? '(APPLY)' : '(dry run, nothing written)'} from ${path.basename(inputFile!)} (extracted ${file.extractedAt})
  Customers ......... ${file.customers.length} (${withCity} with a city, ${file.customers.length - withCity} without)
  With a discount ... ${discounted.length} (${discounted.map((c) => `${c.discount! * 100}%`).join(', ')})
  Report ............ ${reportFile} (personal data: delete it after reading)`);

  const existing = await prisma.customer.count();
  if (existing > 0) {
    throw new Error(
      `Refusing to ingest: ${existing} customer(s) already exist. This import is meant to run once, on an empty customer table.`,
    );
  }
  const importer = await prisma.user.findFirst({
    where: { role: { clearanceLevel: 0 } },
    orderBy: { id: 'asc' },
    select: { id: true, email: true },
  });
  if (!importer) throw new Error('No superuser to record as the creator.');
  console.log(`  Created by ........ user ${importer.id}`);

  if (!apply) return;

  await prisma.$transaction(
    async (tx) => {
      for (const c of file.customers) {
        await tx.customer.create({
          data: {
            name: c.name,
            address: c.address,
            city: c.city,
            town: c.town,
            phone: c.phone,
            note: c.note,
            createdBy: importer.id,
            ...(c.discount && {
              priceFormula: {
                create: { profitMargins: [c.discount.toFixed(4)] },
              },
            }),
          },
        });
      }
    },
    { timeout: 5 * 60 * 1000, maxWait: 30 * 1000 },
  );
  console.log('\nCustomers written.');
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
