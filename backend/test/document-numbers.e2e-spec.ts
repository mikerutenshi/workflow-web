import { Role } from '@/models/role.enum';
import { PrismaService } from '@/prisma/prisma.service';
import { INestApplication } from '@nestjs/common';
import {
  createTestApp,
  Gql,
  makeGroup,
  makeProduct,
  ok,
  resetDatabase,
  signIn,
} from './utils';

const DAY_9 = '2026-12-09T03:00:00.000Z';
const DAY_10 = '2026-12-10T03:00:00.000Z';

// A number keeps the day it was first issued for, even after the record's date
// is edited. The next number must therefore come from the numbers already
// issued for that day, not from the records currently dated on it.
describe('Document numbers after a date change (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let gql: Gql;
  let productId: string;
  let sizeId: string;
  let invId: string;
  let customerId: string;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    gql = await signIn(app, Role.Finance);
    const group = await makeGroup(prisma, '35401', []);
    productId = String(
      (await makeProduct(prisma, 'M35401-Black', group.id)).id,
    );
    sizeId = String(
      (await prisma.size.create({ data: { eu: '40', gender: 'MEN' } })).id,
    );
    invId = String(
      (
        await prisma.inventory.create({
          data: {
            name: 'Toko Bogor',
            address: 'Jl. Pajajaran',
            city: 'BOGOR',
            province: 'Jawa Barat',
            type: 'STOREFRONT',
          },
        })
      ).id,
    );
    customerId = String(
      (
        await prisma.customer.create({
          data: { name: 'Toko Abadi', createdBy: 1 },
        })
      ).id,
    );
  });

  afterAll(async () => {
    await app.close();
  });

  interface Saved {
    id: string;
    no: string;
  }
  interface DocumentKind {
    prefix: string;
    // Saves a new record the way the form does.
    create: (date: string) => Promise<Saved>;
    // Changes only the date; returns the number afterwards.
    move: (id: string, date: string) => Promise<string>;
  }

  const purchaseOrder: DocumentKind = {
    prefix: 'ORD',
    create: async (date) =>
      ok(
        await gql(
          `mutation ($data: PurchaseOrderCreateDto!) {
            saved: createPurchaseOrder(data: $data) { id no: poNo } }`,
          {
            data: {
              customerId,
              date,
              items: [{ productId, itemSizes: [{ sizeId, quantity: 1 }] }],
            },
          },
        ),
      ).saved,
    move: async (id, date) =>
      ok(
        await gql(
          `mutation ($id: ID!, $data: PurchaseOrderUpdateDto!) {
            saved: updatePurchaseOrder(id: $id, data: $data) { no: poNo } }`,
          { id, data: { date } },
        ),
      ).saved.no,
  };

  const workSizes = () => [{ id: sizeId, quantity: 1 }];
  const workOrder: DocumentKind = {
    prefix: 'WRK',
    create: async (date) => {
      const { orderNo } = ok(
        await gql(
          `query ($date: Date!) { orderNo: generateOrderNo(date: $date) }`,
          { date },
        ),
      );
      return ok(
        await gql(
          `mutation ($data: WorkCreateDto!) {
            saved: createWork(data: $data) { id no: orderNo } }`,
          {
            data: {
              date,
              orderNo,
              productId,
              workSizes: workSizes(),
              tagIds: [],
            },
          },
        ),
      ).saved;
    },
    move: async (id, date) =>
      ok(
        await gql(
          `mutation ($id: ID!, $data: WorkUpdateDto!) {
            saved: updateWork(id: $id, data: $data) { no: orderNo } }`,
          { id, data: { date, workSizes: workSizes(), tagIds: [] } },
        ),
      ).saved.no,
  };

  const invAdjItems = () => [
    {
      productId,
      reason: 'COUNT_CORRECTION',
      invAdjItemSizes: [{ sizeId, systemQty: 0, countedQty: 1 }],
    },
  ];
  const adjustment: DocumentKind = {
    prefix: 'ADJ',
    create: async (adjDate) => {
      const { adjNo } = ok(
        await gql(
          `query ($date: Date!) { adjNo: generateInvAdjNo(date: $date) }`,
          { date: adjDate },
        ),
      );
      return ok(
        await gql(
          `mutation ($data: InvAdjCreateDto!) {
            saved: createInvAdj(data: $data) { id no: adjNo } }`,
          { data: { adjNo, invId, adjDate, invAdjItems: invAdjItems() } },
        ),
      ).saved;
    },
    move: async (id, adjDate) =>
      ok(
        await gql(
          `mutation ($id: ID!, $data: InvAdjUpdateDto!) {
            saved: updateInvAdj(id: $id, data: $data) { no: adjNo } }`,
          { id, data: { adjDate, invAdjItems: invAdjItems() } },
        ),
      ).saved.no,
  };

  describe.each([
    ['purchase order', purchaseOrder],
    ['work order', workOrder],
    ['stock adjustment', adjustment],
  ])('%s', (_name, { prefix, create, move }) => {
    it('continues the original day after its only record moves away', async () => {
      const first = await create(DAY_9);
      expect(first.no).toBe(`${prefix}-261209-0001`);
      expect(await move(first.id, DAY_10)).toBe(first.no);

      expect((await create(DAY_9)).no).toBe(`${prefix}-261209-0002`);
    });

    it('starts the new day at 0001 when a record has moved onto it', async () => {
      const first = await create(DAY_9);
      await move(first.id, DAY_10);

      expect((await create(DAY_10)).no).toBe(`${prefix}-261210-0001`);
      expect((await create(DAY_10)).no).toBe(`${prefix}-261210-0002`);
    });
  });
});
