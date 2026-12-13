import { Role } from '@/models/role.enum';
import { PrismaService } from '@/prisma/prisma.service';
import { INestApplication } from '@nestjs/common';
import {
  createTestApp,
  failure,
  Gql,
  makeGroup,
  makeProduct,
  ok,
  resetDatabase,
  signIn,
} from './utils';

const PO = `id poNo status customerId
  items { id productId price discounts
    itemSizes { sizeId quantity planned produced remaining } }`;
const CREATE = `mutation ($data: PurchaseOrderCreateDto!) { createPurchaseOrder(data: $data) { ${PO} } }`;
const UPDATE = `mutation ($id: ID!, $data: PurchaseOrderUpdateDto!) { updatePurchaseOrder(id: $id, data: $data) { ${PO} } }`;
const STATUS = `mutation ($id: ID!, $status: PoStatus!, $reason: String) { setPurchaseOrderStatus(id: $id, status: $status, reason: $reason) { status closeReason } }`;
const DELETE = `mutation ($id: ID!) { deletePurchaseOrder(id: $id) }`;
const CREATE_WORK = `mutation ($data: WorkCreateDto!) { createWork(data: $data) { id purchaseOrderItemId } }`;

const DATE = '2026-12-09T03:00:00.000Z';

describe('Purchase orders (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let gql: Gql;
  let customerId: number;
  let black: number; // M35401-Black, group MSRP 500,000
  let white: number; // M35401-White
  let groupId: number;
  let size40: number;
  let size41: number;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    gql = await signIn(app, Role.Finance);
    groupId = (await makeGroup(prisma, '35401', [])).id;
    await prisma.productGroup.update({
      where: { id: groupId },
      data: { msrp: 500000 },
    });
    black = (await makeProduct(prisma, 'M35401-Black', groupId)).id;
    white = (await makeProduct(prisma, 'M35401-White', groupId)).id;
    size40 = (await prisma.size.create({ data: { eu: '40', gender: 'MEN' } }))
      .id;
    size41 = (await prisma.size.create({ data: { eu: '41', gender: 'MEN' } }))
      .id;
    // 0.80 × 500,000 = 400,000 → rounded up to 10,000, minus 100 = 399,900.
    customerId = (
      await prisma.customer.create({
        data: {
          name: 'Toko Abadi',
          createdBy: 1,
          priceFormula: {
            create: { multiplier: '0.80', profitMargins: ['0.25'] },
          },
        },
      })
    ).id;
  });

  afterAll(async () => {
    await app.close();
  });

  const line = (productId: number, sizes: [number, number][]) => ({
    productId: String(productId),
    itemSizes: sizes.map(([sizeId, quantity]) => ({
      sizeId: String(sizeId),
      quantity,
    })),
  });

  const create = async (
    items: Record<string, unknown>[] = [line(black, [[size40, 10]])],
  ) =>
    ok(
      await gql(CREATE, {
        data: { customerId: String(customerId), date: DATE, items },
      }),
    ).createPurchaseOrder;

  it('numbers orders per date and prices lines from MSRP and the formula', async () => {
    const first = await create();
    const second = await create();
    expect(first.poNo).toBe('ORD-261209-0001');
    expect(second.poNo).toBe('ORD-261209-0002');
    expect(first.status).toBe('OPEN');
    expect(first.items[0]).toMatchObject({
      price: 399900,
      discounts: ['0.2500'],
    });
  });

  it('takes discounts given on the line over the customer default', async () => {
    const po = await create([
      { ...line(black, [[size40, 10]]), discounts: ['0.1', '0.05'] },
    ]);
    expect(po.items[0].discounts).toEqual(['0.1000', '0.0500']);
  });

  it('leaves the price empty when the group has no MSRP', async () => {
    await prisma.productGroup.update({
      where: { id: groupId },
      data: { msrp: null },
    });
    expect((await create()).items[0].price).toBeNull();
  });

  it('refuses a product twice, or an archived customer', async () => {
    const twice = failure(
      await gql(CREATE, {
        data: {
          customerId: String(customerId),
          date: DATE,
          items: [line(black, [[size40, 1]]), line(black, [[size41, 1]])],
        },
      }),
    );
    expect(twice.message).toMatch(/on the order twice/);

    await prisma.customer.update({
      where: { id: customerId },
      data: { archived: true },
    });
    expect(
      failure(
        await gql(CREATE, {
          data: {
            customerId: String(customerId),
            date: DATE,
            items: [line(black, [[size40, 1]])],
          },
        }),
      ).message,
    ).toMatch(/archived/);
    expect(await prisma.purchaseOrder.count()).toBe(0);
  });

  describe('preview and assign on save', () => {
    const PREVIEW = `query ($data: PurchaseOrderPricePreviewDto!) {
      previewPurchaseOrderPrices(data: $data) { productId price discounts } }`;

    it('previews the prices a save then freezes, 50% rule included', async () => {
      const lines = [
        { productId: String(black) },
        { productId: String(white), discounts: ['0.5'] },
      ];
      const { previewPurchaseOrderPrices } = ok(
        await gql(PREVIEW, {
          data: { customerId: String(customerId), lines },
        }),
      );
      // 0.95 × 500,000 = 475,000 → 480,000 − 100 with the 50% bump.
      expect(previewPurchaseOrderPrices).toEqual([
        { productId: String(black), price: 399900, discounts: ['0.2500'] },
        { productId: String(white), price: 479900, discounts: ['0.5000'] },
      ]);
      const po = await create([
        { ...line(black, [[size40, 1]]), expectedPrice: 399900 },
        {
          ...line(white, [[size40, 1]]),
          discounts: ['0.5'],
          expectedPrice: 479900,
        },
      ]);
      expect(po.items.map((i: { price: number }) => i.price)).toEqual([
        399900, 479900,
      ]);
    });

    it('previews the number the next order gets', async () => {
      const { generatePoNo } = ok(
        await gql(`query ($d: Date!) { generatePoNo(date: $d) }`, { d: DATE }),
      );
      expect((await create()).poNo).toBe(generatePoNo);
    });

    it('refuses a new line whose price changed, but never checks a kept line', async () => {
      expect(
        failure(
          await gql(CREATE, {
            data: {
              customerId: String(customerId),
              date: DATE,
              items: [{ ...line(black, [[size40, 1]]), expectedPrice: 1 }],
            },
          }),
        ).message,
      ).toMatch(/price of M35401-Black changed \(Rp 1 → Rp 399,900\)/);

      const po = await create();
      await prisma.productGroup.update({
        where: { id: groupId },
        data: { msrp: 900000 },
      });
      // The kept line keeps 399,900; a stale expectedPrice on it is ignored.
      const { updatePurchaseOrder } = ok(
        await gql(UPDATE, {
          id: po.id,
          data: {
            items: [{ ...line(black, [[size40, 3]]), expectedPrice: 1 }],
          },
        }),
      );
      expect(updatePurchaseOrder.items[0].price).toBe(399900);
    });

    it('numbers orders saved at the same moment one after another', async () => {
      const results = await Promise.all(
        [1, 2, 3].map(() =>
          gql(CREATE, {
            data: {
              customerId: String(customerId),
              date: DATE,
              items: [line(black, [[size40, 1]])],
            },
          }),
        ),
      );
      expect(results.map((r) => ok(r).createPurchaseOrder.poNo).sort()).toEqual(
        ['ORD-261209-0001', 'ORD-261209-0002', 'ORD-261209-0003'],
      );
    });
  });

  describe('update', () => {
    it('keeps a line’s price after the MSRP changes; a new line gets today’s', async () => {
      const po = await create();
      await prisma.productGroup.update({
        where: { id: groupId },
        data: { msrp: 600000 },
      });
      const { updatePurchaseOrder } = ok(
        await gql(UPDATE, {
          id: po.id,
          data: {
            items: [line(black, [[size40, 12]]), line(white, [[size41, 6]])],
          },
        }),
      );
      const byProduct = (id: number) =>
        updatePurchaseOrder.items.find(
          (i: { productId: string }) => i.productId === String(id),
        );
      expect(byProduct(black)).toMatchObject({ price: 399900 });
      expect(byProduct(black).itemSizes[0].quantity).toBe(12);
      // 0.80 × 600,000 = 480,000 → 479,900.
      expect(byProduct(white)).toMatchObject({ price: 479900 });
    });

    it('reprices every line when the customer changes', async () => {
      const po = await create();
      const other = await prisma.customer.create({
        data: { name: 'Toko Baru', createdBy: 1 },
      });
      const { updatePurchaseOrder } = ok(
        await gql(UPDATE, {
          id: po.id,
          data: { customerId: String(other.id) },
        }),
      );
      // No formula: plain MSRP, no discounts.
      expect(updatePurchaseOrder.items[0]).toMatchObject({
        price: 499900,
        discounts: [],
      });
      expect(updatePurchaseOrder.items[0].itemSizes[0].quantity).toBe(10);
    });

    it('is refused once the order is closed, until reopened', async () => {
      const po = await create();
      ok(await gql(STATUS, { id: po.id, status: 'CLOSED', reason: 'Dropped' }));
      expect(
        failure(await gql(UPDATE, { id: po.id, data: { note: 'x' } })).message,
      ).toMatch(/closed; reopen it/);
      ok(await gql(STATUS, { id: po.id, status: 'OPEN' }));
      ok(await gql(UPDATE, { id: po.id, data: { note: 'x' } }));
    });
  });

  describe('work orders', () => {
    let poId: string;
    let itemId: string;

    beforeEach(async () => {
      const po = await create([
        line(black, [
          [size40, 10],
          [size41, 5],
        ]),
      ]);
      poId = po.id;
      itemId = po.items[0].id;
    });

    const work = (productId: number, orderNo: string) =>
      gql(CREATE_WORK, {
        data: {
          date: DATE,
          orderNo,
          productId: String(productId),
          workSizes: [{ id: String(size40), quantity: 4 }],
          note: null,
          tagIds: [],
          purchaseOrderItemId: itemId,
        },
      });

    it('links a work for the same product, and refuses another product', async () => {
      const { createWork } = ok(await work(black, 'WRK-261209-0001'));
      expect(createWork.purchaseOrderItemId).toBe(itemId);
      expect(failure(await work(white, 'WRK-261209-0002')).message).toMatch(
        /isn't on that line/,
      );
    });

    it('counts planned and produced from linked works', async () => {
      const make = (orderNo: string, progress: string, qty: number) =>
        prisma.work.create({
          data: {
            date: new Date(DATE),
            orderNo,
            productId: black,
            progress: progress as never,
            createdBy: 1,
            purchaseOrderItemId: Number(itemId),
            workSizes: { create: [{ sizeId: size40, quantity: qty }] },
          },
        });
      await make('1', 'COMPLETED', 6);
      await make('2', 'IN_PROGRESS', 3);

      const { getPurchaseOrder } = ok(
        await gql(`query ($id: ID!) { getPurchaseOrder(id: $id) { ${PO} } }`, {
          id: poId,
        }),
      );
      expect(getPurchaseOrder.items[0].itemSizes).toEqual([
        {
          sizeId: String(size40),
          quantity: 10,
          planned: 9,
          produced: 6,
          remaining: 4,
        },
        {
          sizeId: String(size41),
          quantity: 5,
          planned: 0,
          produced: 0,
          remaining: 5,
        },
      ]);
    });

    it('keeps a line with works from being removed, and the order from being deleted', async () => {
      ok(await work(black, 'WRK-261209-0001'));
      expect(
        failure(
          await gql(UPDATE, {
            id: poId,
            data: { items: [line(white, [[size40, 1]])] },
          }),
        ).message,
      ).toMatch(/has work orders/);
      expect(failure(await gql(DELETE, { id: poId })).message).toMatch(
        /delete them first/,
      );
      expect(await prisma.purchaseOrderItem.count()).toBe(1);
    });

    const status = (status: string, reason?: string) =>
      gql(STATUS, { id: poId, status, reason });
    const makeWork = (orderNo: string, progress: string, qty: number) =>
      prisma.work.create({
        data: {
          date: new Date(DATE),
          orderNo,
          productId: black,
          progress: progress as never,
          createdBy: 1,
          purchaseOrderItemId: Number(itemId),
          workSizes: { create: [{ sizeId: size40, quantity: qty }] },
        },
      });

    describe('status', () => {
      it('refuses to cancel while work orders exist, until they are deleted', async () => {
        const w = await makeWork('WRK-1', 'IN_PROGRESS', 4);
        expect(failure(await status('CANCELED')).message).toMatch(
          /has work orders WRK-1; delete them first/,
        );
        await prisma.work.delete({ where: { id: w.id } });
        expect(ok(await status('CANCELED')).setPurchaseOrderStatus.status).toBe(
          'CANCELED',
        );
      });

      it('points to closing short when a work order is finished', async () => {
        await makeWork('WRK-1', 'COMPLETED', 4);
        expect(failure(await status('CANCELED')).message).toMatch(
          /finished work orders \(WRK-1\); close it short/,
        );
      });

      it('refuses to close while a work order is unfinished', async () => {
        await makeWork('WRK-1', 'PENDING', 4);
        expect(failure(await status('CLOSED', 'Dropped')).message).toMatch(
          /WRK-1 isn't finished/,
        );
      });

      it('closes short only with a reason, and reopening clears it', async () => {
        await makeWork('WRK-1', 'COMPLETED', 4);
        expect(failure(await status('CLOSED')).message).toMatch(
          /M35401-Black 40: 4 of 10, M35401-Black 41: 0 of 5\); give a reason/,
        );
        expect(
          ok(await status('CLOSED', '  Customer dropped the rest  '))
            .setPurchaseOrderStatus,
        ).toEqual({
          status: 'CLOSED',
          closeReason: 'Customer dropped the rest',
        });
        expect(ok(await status('OPEN')).setPurchaseOrderStatus).toEqual({
          status: 'OPEN',
          closeReason: null,
        });
      });

      it('closes a fully produced order without a reason', async () => {
        await makeWork('WRK-1', 'COMPLETED', 10);
        await prisma.work.create({
          data: {
            date: new Date(DATE),
            orderNo: 'WRK-2',
            productId: black,
            progress: 'COMPLETED',
            createdBy: 1,
            purchaseOrderItemId: Number(itemId),
            workSizes: { create: [{ sizeId: size41, quantity: 5 }] },
          },
        });
        expect(
          ok(await status('CLOSED', 'ignored')).setPurchaseOrderStatus,
        ).toEqual({ status: 'CLOSED', closeReason: null });
      });

      it('takes no new work for a closed order, but keeps linked works editable', async () => {
        const { createWork } = ok(await work(black, 'WRK-261209-0001'));
        await prisma.work.update({
          where: { id: Number(createWork.id) },
          data: { progress: 'COMPLETED' },
        });
        ok(await status('CLOSED', 'Dropped'));
        expect(failure(await work(black, 'WRK-261209-0002')).message).toMatch(
          /is closed/,
        );
        ok(
          await gql(
            `mutation ($id: ID!, $data: WorkUpdateDto!) { updateWork(id: $id, data: $data) { id } }`,
            {
              id: createWork.id,
              data: {
                note: 'still editable',
                workSizes: [{ id: String(size40), quantity: 4 }],
                tagIds: [],
                purchaseOrderItemId: itemId,
              },
            },
          ),
        );
      });
    });

    it('deletes an order without works', async () => {
      expect(ok(await gql(DELETE, { id: poId })).deletePurchaseOrder).toBe(
        true,
      );
      expect(await prisma.purchaseOrderItem.count()).toBe(0);
    });
  });

  it('is Finance and up, but a planner can list orders and link a work', async () => {
    const po = await create();
    const planner = await signIn(app, Role.Planner);

    failure(
      await planner(CREATE, {
        data: {
          customerId: String(customerId),
          date: DATE,
          items: [line(white, [[size40, 1]])],
        },
      }),
    );
    failure(
      await planner(STATUS, { id: po.id, status: 'CLOSED', reason: 'x' }),
    );
    failure(await planner(DELETE, { id: po.id }));
    failure(
      await planner(`query ($id: ID!) { getPurchaseOrder(id: $id) { id } }`, {
        id: po.id,
      }),
    );
    expect(await prisma.purchaseOrder.count()).toBe(1);

    const list = ok(
      await planner(`query { getPurchaseOrders(status: OPEN) { poNo } }`),
    ).getPurchaseOrders;
    expect(list).toEqual([{ poNo: po.poNo }]);

    const linked = ok(
      await planner(CREATE_WORK, {
        data: {
          date: DATE,
          orderNo: 'WRK-261209-0001',
          productId: String(black),
          workSizes: [{ id: String(size40), quantity: 4 }],
          note: null,
          tagIds: [],
          purchaseOrderItemId: po.items[0].id,
        },
      }),
    ).createWork;
    expect(linked.purchaseOrderItemId).toBe(po.items[0].id);
  });
});
