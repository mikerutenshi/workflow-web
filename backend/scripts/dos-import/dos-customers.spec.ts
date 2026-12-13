import { Cities } from '@/models/cities.enum';
import { DOS_CITY_MAP, DosCity } from './dos-city-map';
import {
  buildDosCustomers,
  DOS_CUSTOMERS_FORMAT,
  DOS_CUSTOMERS_VERSION,
  LangganRow,
  OrderRow,
  validateDosCustomers,
} from './dos-customers';

const MAP: Record<string, DosCity> = {
  BANDUNG: { city: 'Bandung' },
  GOMBONG: { city: 'Kebumen', town: 'Gombong' },
  'JL NAROGONG': { city: null, toAddress: true },
  PLERED: { city: 'Purwakarta', town: 'Plered', review: 'two Plereds' },
};
const TODAY = '20261209';

function row(code: string, name: string, over: Partial<LangganRow> = {}) {
  return {
    KODE_LGN: code,
    NAMA_LGN: name,
    ALAMAT: '',
    KOTA: '',
    TELP: '',
    DISC: '0.00',
    ...over,
  };
}
const order = (code: string, date: string): OrderRow => ({
  KODE_LGN: code,
  TGL_ORDER: date,
});

describe('buildDosCustomers', () => {
  it('keeps only customers who ordered, with their order summary', () => {
    const { customers } = buildDosCustomers(
      [row('1', 'TOKO A'), row('2', 'TOKO B')],
      [order('1', '20250101'), order('1', '20251103'), order('1', '20300101')],
      MAP,
      TODAY,
    );
    expect(customers).toHaveLength(1);
    // The 2030 typo counts as an order, not as the last one.
    expect(customers[0]).toMatchObject({
      name: 'Toko A',
      note: 'DOS: 3 orders, last 2025-11-03',
      oldCodes: ['1'],
    });
  });

  it('cleans text, maps the city and turns DISC into a fraction', () => {
    const { customers } = buildDosCustomers(
      [
        row('1', ' TOKO  A ', {
          ALAMAT: ' JL. PASAR  1 ',
          KOTA: ' gombong ',
          TELP: '0287 471234',
          DISC: '25.00',
        }),
      ],
      [order('1', '20250101')],
      MAP,
      TODAY,
    );
    expect(customers[0]).toEqual({
      name: 'Toko A',
      address: 'Jl. Pasar 1',
      city: 'Kebumen',
      town: 'Gombong',
      phone: '0287471234',
      note: 'DOS: 1 order, last 2025-01-01',
      discount: 0.25,
      oldCodes: ['1'],
    });
  });

  it('keeps only valid phone numbers, moving the rest where they belong', () => {
    const { customers, issues } = buildDosCustomers(
      [
        row('1', 'TOKO A', { TELP: '+62 812-3456-7890' }),
        row('2', 'TOKO B', { ALAMAT: 'PASAR 2', TELP: 'RANCAEKEK' }),
        row('3', 'TOKO C', { TELP: '471234,471235' }),
        row('4', 'TOKO D', { TELP: ')' }),
      ],
      ['1', '2', '3', '4'].map((c) => order(c, '20250101')),
      MAP,
      TODAY,
    );
    expect(
      customers.map(({ phone, address, note }) => ({ phone, address, note })),
    ).toEqual([
      {
        phone: '081234567890',
        address: null,
        note: 'DOS: 1 order, last 2025-01-01',
      },
      {
        phone: null,
        address: 'Pasar 2, Rancaekek',
        note: 'DOS: 1 order, last 2025-01-01',
      },
      {
        phone: null,
        address: null,
        note: 'DOS: 1 order, last 2025-01-01. Old phone: 471234,471235',
      },
      { phone: null, address: null, note: 'DOS: 1 order, last 2025-01-01' },
    ]);
    expect(
      issues.map((i) => i.kind).filter((k) => k.startsWith('phone')),
    ).toEqual(['phone-to-address', 'phone-to-note', 'phone-dropped']);
  });

  it('moves an address-like city into the address', () => {
    const { customers } = buildDosCustomers(
      [row('1', 'TOKO A', { ALAMAT: 'RUKO 5', KOTA: 'JL NAROGONG' })],
      [order('1', '20250101')],
      MAP,
      TODAY,
    );
    expect(customers[0]).toMatchObject({
      address: 'Ruko 5, Jl Narogong',
      city: null,
      town: null,
    });
  });

  it('stops on a city missing from the map', () => {
    expect(() =>
      buildDosCustomers(
        [row('1', 'TOKO A', { KOTA: 'ATLANTIS' })],
        [order('1', '20250101')],
        MAP,
        TODAY,
      ),
    ).toThrow(/no entry for: ATLANTIS/);
  });

  it('merges repeated rows of one code, reporting differences', () => {
    const { customers, issues } = buildDosCustomers(
      [
        row('1', 'TOKO A', { TELP: '0221111111' }),
        row('1', 'TOKO A', { TELP: '0221111111' }),
        row('1', 'TOKO A', { TELP: '0222222222' }),
      ],
      [order('1', '20250101')],
      MAP,
      TODAY,
    );
    expect(customers).toHaveLength(1);
    expect(customers[0].phone).toBe('0221111111');
    expect(
      issues.filter((i) => i.kind === 'customer-duplicate-row'),
    ).toHaveLength(1);
  });

  it('splits one code holding two names into two customers', () => {
    const { customers, issues } = buildDosCustomers(
      [row('1', 'TOKO A'), row('1', 'TOKO B')],
      [order('1', '20250101')],
      MAP,
      TODAY,
    );
    expect(customers.map((c) => c.name)).toEqual(['Toko A', 'Toko B']);
    expect(issues.map((i) => i.kind)).toContain('customer-code-shared');
  });

  it('merges one shop entered under two codes, combining its orders', () => {
    const shop = { ALAMAT: 'JL. A 1', KOTA: 'GOMBONG', TELP: '0221111111' };
    const { customers, issues } = buildDosCustomers(
      [row('1', 'TOKO A', shop), row('2', 'TOKO A', shop)],
      [order('1', '20230731'), order('2', '20250712'), order('2', '20240101')],
      MAP,
      TODAY,
    );
    expect(customers).toHaveLength(1);
    expect(customers[0]).toMatchObject({
      note: 'DOS: 3 orders, last 2025-07-12',
      oldCodes: ['1', '2'],
    });
    expect(issues.map((i) => i.kind)).toContain('customer-codes-merged');
  });

  it('stops when one name has different details under two codes', () => {
    expect(() =>
      buildDosCustomers(
        [
          row('1', 'TOKO A', { TELP: '0221111111' }),
          row('2', 'TOKO A', { TELP: '0222222222' }),
        ],
        [order('1', '20250101'), order('2', '20250101')],
        MAP,
        TODAY,
      ),
    ).toThrow(/share the name "TOKO A"/);
  });

  it('skips a nameless row and reports the rest worth a look', () => {
    const { customers, issues } = buildDosCustomers(
      [
        row('1', ''),
        // 25 characters: the old field's width, so probably cut off.
        row('2', 'TOKO DENGAN NAMA PANJANGX', { KOTA: 'BANDUNG' }),
        row('3', 'TOKO C', { KOTA: 'PLERED' }),
      ],
      ['1', '2', '3'].map((c) => order(c, '20250101')),
      MAP,
      TODAY,
    );
    expect(customers.map((c) => c.name)).toEqual([
      'Toko C',
      'Toko Dengan Nama Panjangx',
    ]);
    expect(issues.map((i) => i.kind).sort()).toEqual([
      'city-review',
      'customer-name-maybe-cut',
      'customer-no-name',
    ]);
  });
});

describe('DOS_CITY_MAP', () => {
  it('only uses cities from the Cities enum', () => {
    const cities = new Set<string>(Object.values(Cities));
    const unknown = Object.entries(DOS_CITY_MAP)
      .filter(([, v]) => v.city !== null && !cities.has(v.city))
      .map(([k, v]) => `${k} → ${v.city}`);
    expect(unknown).toEqual([]);
  });

  it('is keyed by upper-case text with single spaces', () => {
    for (const key of Object.keys(DOS_CITY_MAP)) {
      expect(key).toBe(key.toUpperCase().replace(/\s+/g, ' ').trim());
    }
  });
});

describe('validateDosCustomers', () => {
  const file = (customers: unknown[]) => ({
    format: DOS_CUSTOMERS_FORMAT,
    version: DOS_CUSTOMERS_VERSION,
    extractedAt: '',
    source: '',
    customers,
  });

  it('accepts a good file and refuses a repeated name', () => {
    const c = { name: 'Toko A', discount: null };
    expect(() => validateDosCustomers(file([c]))).not.toThrow();
    expect(() =>
      validateDosCustomers(file([c, { ...c, name: 'TOKO A' }])),
    ).toThrow(/appears twice/);
  });
});
