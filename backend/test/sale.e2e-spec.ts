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

const CREATE = `mutation ($data: SaleCreateDto!) { createSale(data: $data) {
  id saleNo saleItems { productId price discounts } } }`;
const GET = `query ($id: ID!) { getSale(id: $id) { saleNo saleItems { price discounts } } }`;
const PERFORMANCE = `query ($s: Date!, $e: Date!) { getSalePerformance(startDate: $s, endDate: $e) {
  sku totalQuantity totalAmount } }`;

const DATE = '2026-12-09T03:00:00.000Z';

describe('Sales (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let gql: Gql;
  let invId: number;
  let groupId: number;
  let black: number; // M35401-Black, group MSRP 500,000
  let size40: number;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    gql = await signIn(app);
    groupId = (await makeGroup(prisma, '35401', [])).id;
    await prisma.productGroup.update({
      where: { id: groupId },
      data: { msrp: 500000 },
    });
    black = (await makeProduct(prisma, 'M35401-Black', groupId)).id;
    size40 = (await prisma.size.create({ data: { eu: '40', gender: 'MEN' } }))
      .id;
    // 0.80 × 500,000 = 400,000 → rounded up to 10,000, minus 100 = 399,900.
    invId = (
      await prisma.inventory.create({
        data: {
          name: 'Toko Bogor',
          address: 'Jl. Pajajaran',
          city: 'BOGOR',
          province: 'Jawa Barat',
          type: 'STOREFRONT',
          priceFormula: { create: { multiplier: '0.80' } },
        },
      })
    ).id;
    await prisma.invToProduct.create({
      data: {
        invId,
        productId: black,
        discounts: ['0.25'],
        invProductSizes: { create: [{ sizeId: size40, quantity: 50 }] },
      },
    });
  });

  afterAll(async () => {
    await app.close();
  });

  const sell = (quantity = 2, expectedPrice?: number | null) =>
    gql(CREATE, {
      data: {
        date: DATE,
        saleItems: [
          {
            invId: String(invId),
            productId: String(black),
            expectedPrice,
            saleItemSizes: [{ sizeId: String(size40), quantity }],
          },
        ],
      },
    });

  it('assigns the number and freezes the price and discounts', async () => {
    const { createSale } = ok(await sell(2, 399900));
    expect(createSale.saleNo).toBe('SAL-261209-0001');
    expect(createSale.saleItems).toEqual([
      { productId: String(black), price: 399900, discounts: ['0.2500'] },
    ]);

    // Later changes to the MSRP and the store's discounts don't touch it.
    await prisma.productGroup.update({
      where: { id: groupId },
      data: { msrp: 900000 },
    });
    await prisma.invToProduct.update({
      where: { invId_productId: { invId, productId: black } },
      data: { discounts: ['0.5'] },
    });
    const { getSale } = ok(await gql(GET, { id: createSale.id }));
    expect(getSale.saleItems).toEqual([
      { price: 399900, discounts: ['0.2500'] },
    ]);
  });

  it('refuses a price that changed since the form showed it', async () => {
    expect(failure(await sell(2, 349900)).message).toBe(
      'The price of M35401-Black changed (Rp 349,900 → Rp 399,900); check and save again.',
    );
    expect(await prisma.sale.count()).toBe(0);
  });

  it('saves no price when the group has no MSRP', async () => {
    await prisma.productGroup.update({
      where: { id: groupId },
      data: { msrp: null },
    });
    const { createSale } = ok(await sell(1, null));
    expect(createSale.saleItems[0].price).toBeNull();
  });

  it('numbers sales saved at the same moment one after another', async () => {
    const results = await Promise.all([sell(1), sell(1), sell(1)]);
    const numbers = results.map((r) => ok(r).createSale.saleNo).sort();
    expect(numbers).toEqual([
      'SAL-261209-0001',
      'SAL-261209-0002',
      'SAL-261209-0003',
    ]);
  });

  it('reports the net value from the frozen prices', async () => {
    ok(await sell(2));
    const { getSalePerformance } = ok(
      await gql(PERFORMANCE, {
        s: '2026-12-01T00:00:00.000Z',
        e: '2026-12-31T00:00:00.000Z',
      }),
    );
    // 2 × 399,900 × (1 − 0.25) = 599,850.
    expect(getSalePerformance).toEqual([
      { sku: 'M35401-Black', totalQuantity: 2, totalAmount: 599850 },
    ]);
  });
});
