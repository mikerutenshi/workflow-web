import { DosCity } from './dos-city-map';
import { isValidPhone, normalizePhone } from '../../src/utils/phone.util';
import { ADDRESS_RULES, CUSTOMER_NAME_RULES, niceName } from './dos-names';

export const DOS_CUSTOMERS_FORMAT = 'workflow-dos-customers';
export const DOS_CUSTOMERS_VERSION = 1;

/** One customer to create. Personal data: the file is never committed. */
export interface DosCustomer {
  name: string;
  address: string | null;
  city: string | null;
  town: string | null;
  phone: string | null;
  /** "DOS: <n> orders, last <yyyy-mm-dd>" */
  note: string;
  /** The old DISC as a fraction (0.25), or null. Becomes a price formula. */
  discount: number | null;
  /** KODE_LGN values merged into this customer; for the report only. */
  oldCodes: string[];
}

export interface DosCustomersFile {
  format: typeof DOS_CUSTOMERS_FORMAT;
  version: typeof DOS_CUSTOMERS_VERSION;
  extractedAt: string;
  source: string;
  customers: DosCustomer[];
}

/** LANGGAN.DBF and ORDERJL.DBF rows, as the extract's reader gives them. */
export type LangganRow = Record<
  'KODE_LGN' | 'NAMA_LGN' | 'ALAMAT' | 'KOTA' | 'TELP' | 'DISC',
  string
>;
export type OrderRow = Record<'KODE_LGN' | 'TGL_ORDER', string>;

export interface Issue {
  kind: string;
  old: string;
  target: string;
  detail: string;
}

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();
export const cityKey = (kota: string) => clean(kota).toUpperCase();
const isoDate = (yyyymmdd: string) =>
  `${yyyymmdd.slice(0, 4)}-${yyyymmdd.slice(4, 6)}-${yyyymmdd.slice(6, 8)}`;

/**
 * Customers who ordered at least once, ready to import.
 * - Rows repeated under one code merge (the old table has exact copies, and
 *   copies differing only in fields not imported). If their details differ,
 *   the first row wins and the difference is reported.
 * - One code holding two different names: two customers, reported.
 * - One name under several codes with the same details: one customer, orders
 *   combined, reported. Different details under one name stops the extract:
 *   that needs a person to decide.
 * - City through `cityMap`; a KOTA value missing from it stops the extract.
 * - Name and address go from ALL CAPS to title case (dos-names.ts).
 * - Phone: a valid number is stored digits-only; a place name in the field
 *   moves to the address, a partial number to the note.
 * - Orders dated after `today` (YYYYMMDD; typos like 2030) don't count as
 *   the last order.
 */
export function buildDosCustomers(
  rows: LangganRow[],
  orders: OrderRow[],
  cityMap: Record<string, DosCity>,
  today: string,
): { customers: DosCustomer[]; issues: Issue[] } {
  const issues: Issue[] = [];
  const issue = (kind: string, old: string, target: string, detail = '') =>
    issues.push({ kind, old, target, detail });

  const stats = new Map<string, { count: number; last: string }>();
  for (const o of orders) {
    const s = stats.get(o.KODE_LGN) ?? { count: 0, last: '' };
    s.count++;
    if (o.TGL_ORDER && o.TGL_ORDER <= today && o.TGL_ORDER > s.last) {
      s.last = o.TGL_ORDER;
    }
    stats.set(o.KODE_LGN, s);
  }

  const missing = new Set(
    rows
      .filter((r) => stats.has(r.KODE_LGN) && clean(r.KOTA))
      .map((r) => cityKey(r.KOTA))
      .filter((k) => !cityMap[k]),
  );
  if (missing.size) {
    throw new Error(
      `dos-city-map.ts has no entry for: ${[...missing].sort().join(', ')}`,
    );
  }

  // Rows of ordering customers, one per (code, name).
  type Entry = { code: string; row: LangganRow; key: string };
  const entries: Entry[] = [];
  for (const row of rows) {
    if (!stats.has(row.KODE_LGN)) continue;
    const name = clean(row.NAMA_LGN);
    if (!name) {
      issue('customer-no-name', row.KODE_LGN, '', 'skipped');
      continue;
    }
    const same = entries.find(
      (e) => e.code === row.KODE_LGN && clean(e.row.NAMA_LGN) === name,
    );
    if (same) {
      const differs = (['ALAMAT', 'KOTA', 'TELP', 'DISC'] as const).filter(
        (f) => clean(same.row[f]) !== clean(row[f]),
      );
      if (differs.length) {
        issue(
          'customer-duplicate-row',
          row.KODE_LGN,
          name,
          `kept the first row; the other differs in ${differs.join(', ')}`,
        );
      }
      continue;
    }
    if (entries.some((e) => e.code === row.KODE_LGN)) {
      issue(
        'customer-code-shared',
        row.KODE_LGN,
        name,
        'one old code, two names: imported as two customers sharing its order count',
      );
    }
    entries.push({ code: row.KODE_LGN, row, key: name.toUpperCase() });
  }

  // One customer per name.
  const byName = new Map<string, Entry[]>();
  for (const e of entries) byName.set(e.key, [...(byName.get(e.key) ?? []), e]);

  const customers: DosCustomer[] = [];
  for (const group of byName.values()) {
    const [first] = group;
    const details = (r: LangganRow) =>
      ['ALAMAT', 'KOTA', 'TELP'].map((f) => clean(r[f as 'ALAMAT'])).join('|');
    if (group.some((e) => details(e.row) !== details(first.row))) {
      throw new Error(
        `Codes ${group.map((e) => e.code).join(', ')} share the name "${clean(first.row.NAMA_LGN)}" but not the address, city or phone; decide which to keep.`,
      );
    }
    const codes = [...new Set(group.map((e) => e.code))];
    if (codes.length > 1) {
      issue(
        'customer-codes-merged',
        codes.join(' '),
        clean(first.row.NAMA_LGN),
        'same name and details under several codes: one customer, orders combined',
      );
    }

    const row = first.row;
    const name = clean(row.NAMA_LGN);
    const kota = clean(row.KOTA);
    const mapped = kota ? cityMap[cityKey(kota)] : { city: null };
    if (!kota) issue('customer-no-city', row.KODE_LGN, name);
    if (mapped.review) {
      issue('city-review', row.KODE_LGN, name, `${kota}: ${mapped.review}`);
    }
    if (name.length >= 25) {
      issue(
        'customer-name-maybe-cut',
        row.KODE_LGN,
        name,
        'the old program kept 25 characters',
      );
    }

    const count = codes.reduce((n, c) => n + stats.get(c)!.count, 0);
    const last =
      codes
        .map((c) => stats.get(c)!.last)
        .sort()
        .pop() ?? '';
    const disc = Number(row.DISC) || 0;

    // The app only takes a valid number. The old field also holds place
    // names, which belong to the address, and numbers without an area code,
    // which are kept in the note so nothing is lost.
    const telp = clean(row.TELP);
    let phone: string | null = null;
    let telpToAddress = '';
    let oldPhone = '';
    if (telp && isValidPhone(telp)) {
      phone = normalizePhone(telp);
    } else if (/[A-Za-z]{3}/.test(telp)) {
      telpToAddress = telp;
      issue('phone-to-address', row.KODE_LGN, name, telp);
    } else if (/\d/.test(telp)) {
      oldPhone = telp;
      issue('phone-to-note', row.KODE_LGN, name, `${telp}: not a full number`);
    } else if (telp) {
      issue('phone-dropped', row.KODE_LGN, name, telp);
    }

    const address = [
      clean(row.ALAMAT),
      mapped.toAddress ? kota : '',
      telpToAddress,
    ]
      .filter(Boolean)
      .join(', ');
    // The report above keeps the old spelling, so it matches the old program.
    customers.push({
      name: niceName(name, CUSTOMER_NAME_RULES),
      address: address ? niceName(address, ADDRESS_RULES) : null,
      city: mapped.city,
      town: mapped.town ?? null,
      phone,
      note:
        `DOS: ${count} order${count === 1 ? '' : 's'}${last ? `, last ${isoDate(last)}` : ''}` +
        (oldPhone ? `. Old phone: ${oldPhone}` : ''),
      discount: disc > 0 ? disc / 100 : null,
      oldCodes: codes,
    });
  }

  customers.sort((a, b) => a.name.localeCompare(b.name));
  return { customers, issues };
}

/** Throws a readable error if `data` isn't a complete, consistent file. */
export function validateDosCustomers(data: unknown): DosCustomersFile {
  const fail = (msg: string): never => {
    throw new Error(
      `Not a valid ${DOS_CUSTOMERS_FORMAT} v${DOS_CUSTOMERS_VERSION} file: ${msg}`,
    );
  };
  const f = data as Partial<DosCustomersFile>;
  if (f?.format !== DOS_CUSTOMERS_FORMAT)
    fail(`format is "${String(f?.format)}"`);
  if (f.version !== DOS_CUSTOMERS_VERSION)
    fail(`version is ${String(f.version)}`);
  if (!Array.isArray(f.customers)) fail('customers is not a list');
  const names = new Set<string>();
  for (const c of f.customers!) {
    if (typeof c?.name !== 'string' || !c.name) fail('a customer has no name');
    const key = c.name.toUpperCase();
    if (names.has(key)) fail(`"${c.name}" appears twice`);
    names.add(key);
    if (c.phone != null && !isValidPhone(c.phone)) {
      fail(`"${c.name}" has phone "${c.phone}"`);
    }
    if (c.discount !== null && !(c.discount > 0 && c.discount < 1)) {
      fail(`"${c.name}" has discount ${String(c.discount)}`);
    }
  }
  return f as DosCustomersFile;
}
