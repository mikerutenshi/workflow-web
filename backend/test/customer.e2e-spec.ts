import { Role } from '@/models/role.enum';
import { PrismaService } from '@/prisma/prisma.service';
import { INestApplication } from '@nestjs/common';
import {
  createTestApp,
  failure,
  Gql,
  ok,
  resetDatabase,
  signIn,
} from './utils';

const FIELDS = `id name address city town phone note archived purchaseOrderCount
  priceFormula { multiplier offset profitMargins }`;
const CREATE = `mutation ($data: CustomerCreateDto!) { createCustomer(data: $data) { ${FIELDS} } }`;
const UPDATE = `mutation ($id: ID!, $data: CustomerUpdateDto!) { updateCustomer(id: $id, data: $data) { ${FIELDS} } }`;
const LIST = `query ($all: Boolean!) { getCustomers(includeArchived: $all) { name archived } }`;
const DELETE = `mutation ($id: ID!) { deleteCustomer(id: $id) }`;

describe('Customers (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let gql: Gql;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    gql = await signIn(app, Role.Finance);
  });

  afterAll(async () => {
    await app.close();
  });

  const create = async (data: Record<string, unknown>) =>
    ok(await gql(CREATE, { data })).createCustomer;

  it('creates a customer, trimming text and storing blanks as null', async () => {
    const customer = await create({
      name: '  Toko Abadi ',
      address: ' Jl. Merdeka 1 ',
      city: 'Kebumen',
      town: 'Gombong',
      phone: '',
      priceFormula: {
        multiplier: '0.80',
        offset: null,
        profitMargins: ['0.2500'],
      },
    });
    expect(customer).toMatchObject({
      name: 'Toko Abadi',
      address: 'Jl. Merdeka 1',
      city: 'Kebumen',
      town: 'Gombong',
      phone: null,
      archived: false,
      purchaseOrderCount: 0,
      priceFormula: {
        multiplier: '0.80',
        offset: null,
        profitMargins: ['0.2500'],
      },
    });
  });

  it('only takes a city from the Cities list', async () => {
    const error = failure(
      await gql(CREATE, { data: { name: 'Toko Abadi', city: 'Gombong' } }),
    );
    expect(JSON.stringify(error)).toMatch(/city/);
    expect(await prisma.customer.count()).toBe(0);
  });

  it('stores a phone number digits-only and refuses one that is not a number', async () => {
    const customer = await create({
      name: 'Toko Abadi',
      phone: '+62 812-3456-7890',
    });
    expect(customer.phone).toBe('081234567890');

    for (const phone of ['471234', 'RANCAEKEK', '0812 3456 7890 1234']) {
      const error = failure(
        await gql(CREATE, { data: { name: `Toko ${phone}`, phone } }),
      );
      expect(JSON.stringify(error)).toMatch(/Indonesian number/);
    }
    expect(await prisma.customer.count()).toBe(1);
  });

  it('refuses a duplicate name, also after trimming', async () => {
    await create({ name: 'Toko Abadi' });
    const error = failure(
      await gql(CREATE, { data: { name: 'Toko Abadi  ' } }),
    );
    expect(error.extensions?.code).toBe('DUPLICATE');
  });

  describe('price formula on update', () => {
    let id: string;
    beforeEach(async () => {
      id = (
        await create({
          name: 'Toko Abadi',
          priceFormula: { multiplier: '0.80', profitMargins: ['0.2500'] },
        })
      ).id;
    });

    it('is kept when omitted', async () => {
      const { updateCustomer } = ok(
        await gql(UPDATE, { id, data: { phone: '0287-471234' } }),
      );
      expect(updateCustomer.phone).toBe('0287471234');
      expect(updateCustomer.priceFormula.profitMargins).toEqual(['0.2500']);
    });

    it('is replaced when given', async () => {
      const { updateCustomer } = ok(
        await gql(UPDATE, {
          id,
          data: { priceFormula: { offset: 5000, profitMargins: [] } },
        }),
      );
      expect(updateCustomer.priceFormula).toEqual({
        multiplier: null,
        offset: 5000,
        profitMargins: [],
      });
      expect(await prisma.priceFormula.count()).toBe(1);
    });

    it('is removed when null', async () => {
      const { updateCustomer } = ok(
        await gql(UPDATE, { id, data: { priceFormula: null } }),
      );
      expect(updateCustomer.priceFormula).toBeNull();
      expect(await prisma.priceFormula.count()).toBe(0);
    });
  });

  it('hides archived customers unless asked for', async () => {
    const { id } = await create({ name: 'Toko Lama' });
    await create({ name: 'Toko Baru' });
    ok(await gql(UPDATE, { id, data: { archived: true } }));

    const active = ok(await gql(LIST, { all: false })).getCustomers;
    expect(active.map((c: { name: string }) => c.name)).toEqual(['Toko Baru']);
    const all = ok(await gql(LIST, { all: true })).getCustomers;
    expect(all.map((c: { name: string }) => c.name)).toEqual([
      'Toko Baru',
      'Toko Lama',
    ]);
  });

  describe('delete', () => {
    it('removes a customer without orders, with its price formula', async () => {
      const { id } = await create({
        name: 'Toko Abadi',
        priceFormula: { profitMargins: ['0.2500'] },
      });
      expect(ok(await gql(DELETE, { id })).deleteCustomer).toBe(true);
      expect(await prisma.customer.count()).toBe(0);
      expect(await prisma.priceFormula.count()).toBe(0);
    });

    it('is blocked while the customer has purchase orders', async () => {
      const { id } = await create({ name: 'Toko Abadi' });
      await prisma.purchaseOrder.create({
        data: {
          poNo: 'ORD-261209-0001',
          customerId: Number(id),
          date: new Date(),
          createdBy: 1,
        },
      });
      const error = failure(await gql(DELETE, { id }));
      expect(error.extensions?.code).toBe('IN_USE');
      expect(await prisma.customer.count()).toBe(1);
    });
  });

  // The CHECK constraint added by hand in the migration.
  describe('a price formula has exactly one owner', () => {
    it('refuses a formula with no owner', async () => {
      await expect(
        prisma.priceFormula.create({ data: { profitMargins: [] } }),
      ).rejects.toThrow(/PriceFormula_one_owner/);
    });

    it('refuses a formula owned by an inventory and a customer', async () => {
      const customer = await prisma.customer.create({
        data: { name: 'Toko Abadi', createdBy: 1 },
      });
      const inventory = await prisma.inventory.create({
        data: {
          name: 'Gudang',
          address: 'Jl. Pabrik',
          city: 'Bandung',
          province: 'Jawa Barat',
          type: 'STORAGE',
        },
      });
      await expect(
        prisma.priceFormula.create({
          data: {
            profitMargins: [],
            invId: inventory.id,
            customerId: customer.id,
          },
        }),
      ).rejects.toThrow(/PriceFormula_one_owner/);
    });
  });

  it('is Finance and up', async () => {
    const planner = await signIn(app, Role.Planner);
    failure(await planner(CREATE, { data: { name: 'Toko Baru' } }));
    failure(await planner(LIST, { all: true }));
    expect(await prisma.customer.count()).toBe(0);
  });
});
