import { MaterialUnit } from '@/generated/prisma/client';
import { PrismaService } from '@/prisma/prisma.service';
import { INestApplication } from '@nestjs/common';
import {
  createTestApp,
  failure,
  Gql,
  makeGroup,
  makeMaterial,
  makePart,
  makeProduct,
  ok,
  resetDatabase,
  signIn,
} from './utils';

const CREATE = `
  mutation ($data: ProductGroupCreateDto!) {
    createProductGroup(data: $data) { id }
  }`;
const UPDATE = `
  mutation ($id: ID!, $data: ProductGroupUpdateDto!) {
    updateProductGroup(id: $id, data: $data) { id }
  }`;
const GET = `
  query ($id: ID!) {
    getProductGroup(id: $id) { name bomLines { partId order quantity unit } }
  }`;

type Line = {
  partId: number;
  order: number;
  quantity: string;
  unit: MaterialUnit;
};

describe('Shoe group bill of materials (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let gql: Gql;
  let upper: number; // single
  let lapis: number; // repeatable
  let sole: number; // single
  let categoryId: number;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    gql = await signIn(app);
    upper = (await makePart(prisma, 'Upper Utama', 1)).id;
    lapis = (await makePart(prisma, 'Lapis', 2, true)).id;
    sole = (await makePart(prisma, 'Sol', 3)).id;
    categoryId = (
      await prisma.productCategory.create({
        data: { name: 'Sneakers', gender: 'MEN' },
      })
    ).id;
  });

  afterAll(async () => {
    await app.close();
  });

  // GraphQL takes IDs as strings.
  const wire = (lines: Line[]) =>
    lines.map((l) => ({ ...l, partId: String(l.partId) }));

  describe('one line per non-repeatable part', () => {
    it('refuses two lines of a single part on create', async () => {
      const error = failure(
        await gql(CREATE, {
          data: {
            skuNumeric: '35401',
            productCategoryId: String(categoryId),
            name: null,
            bomLines: wire([
              {
                partId: sole,
                order: 1,
                quantity: '1',
                unit: MaterialUnit.PAIR,
              },
              {
                partId: sole,
                order: 2,
                quantity: '1',
                unit: MaterialUnit.PAIR,
              },
            ]),
          },
        }),
      );
      expect(error.message).toBe('A shoe group can have only one Sol line.');
      expect(await prisma.productGroup.count()).toBe(0);
    });

    it('allows several lines of a repeatable part', async () => {
      const { createProductGroup } = ok(
        await gql(CREATE, {
          data: {
            skuNumeric: '35401',
            productCategoryId: String(categoryId),
            name: null,
            bomLines: wire([
              {
                partId: lapis,
                order: 1,
                quantity: '1.25',
                unit: MaterialUnit.SQFT,
              },
              {
                partId: lapis,
                order: 2,
                quantity: '0.5',
                unit: MaterialUnit.SQFT,
              },
            ]),
          },
        }),
      );
      const { getProductGroup } = ok(
        await gql(GET, { id: createProductGroup.id }),
      );
      expect(getProductGroup.bomLines).toEqual([
        { partId: String(lapis), order: 1, quantity: '1.25', unit: 'SQFT' },
        { partId: String(lapis), order: 2, quantity: '0.50', unit: 'SQFT' },
      ]);
    });

    it('refuses a second single line on update and changes nothing', async () => {
      const group = await makeGroup(prisma, '35401', [
        { partId: sole, order: 1, quantity: '1', unit: MaterialUnit.PAIR },
      ]);
      const error = failure(
        await gql(UPDATE, {
          id: group.id,
          data: {
            name: 'Renamed',
            bomLines: wire([
              {
                partId: sole,
                order: 1,
                quantity: '1',
                unit: MaterialUnit.PAIR,
              },
              {
                partId: sole,
                order: 2,
                quantity: '1',
                unit: MaterialUnit.PAIR,
              },
            ]),
          },
        }),
      );
      expect(error.message).toBe('A shoe group can have only one Sol line.');
      const { getProductGroup } = ok(await gql(GET, { id: group.id }));
      expect(getProductGroup.name).toBeNull();
      expect(getProductGroup.bomLines).toHaveLength(1);
    });

    it('refuses the same (part, #) twice', async () => {
      const error = failure(
        await gql(CREATE, {
          data: {
            skuNumeric: '35401',
            productCategoryId: String(categoryId),
            name: null,
            bomLines: wire([
              {
                partId: lapis,
                order: 1,
                quantity: '1',
                unit: MaterialUnit.SQFT,
              },
              {
                partId: lapis,
                order: 1,
                quantity: '2',
                unit: MaterialUnit.SQFT,
              },
            ]),
          },
        }),
      );
      expect(error.message).toMatch(/listed twice/);
    });
  });

  describe('line sync keeps or clears products’ material choices', () => {
    let groupId: number;
    let productId: number;
    const start: Line[] = [];

    beforeEach(async () => {
      start.length = 0;
      start.push(
        { partId: upper, order: 1, quantity: '1.50', unit: MaterialUnit.SQFT },
        { partId: lapis, order: 1, quantity: '1.00', unit: MaterialUnit.SQFT },
        { partId: lapis, order: 2, quantity: '0.50', unit: MaterialUnit.SQFT },
      );
      const leather = await makeMaterial(
        prisma,
        'K.Mill Black',
        MaterialUnit.SQFT,
      );
      const cloth = await makeMaterial(prisma, 'Kain Hitam', MaterialUnit.M2);
      groupId = (await makeGroup(prisma, '35401', start)).id;
      productId = (
        await makeProduct(prisma, 'M35401-Black', groupId, [
          { partId: upper, order: 1, materialId: leather.id },
          { partId: lapis, order: 1, materialId: cloth.id },
          { partId: lapis, order: 2, materialId: cloth.id },
        ])
      ).id;
    });

    // Remaining choices as "partId:order".
    async function choices(): Promise<string[]> {
      const rows = await prisma.materialToProduct.findMany({
        where: { productId },
        orderBy: [{ partId: 'asc' }, { order: 'asc' }],
      });
      return rows.map((r) => `${r.partId}:${r.order}`);
    }

    const update = (lines: Line[]) =>
      gql(UPDATE, { id: groupId, data: { bomLines: wire(lines) } });

    it('keeps choices when quantities change', async () => {
      ok(await update(start.map((l) => ({ ...l, quantity: '9.99' }))));
      expect(await choices()).toHaveLength(3);
      const lines = await prisma.partToProductGroup.findMany({
        where: { productGroupId: groupId },
      });
      expect(lines.every((l) => l.quantity.toFixed(2) === '9.99')).toBe(true);
    });

    it('keeps choices when the unit stays in its dimension', async () => {
      ok(
        await update(
          start.map((l) =>
            l.partId === upper ? { ...l, unit: MaterialUnit.M2 } : l,
          ),
        ),
      );
      expect(await choices()).toHaveLength(3);
    });

    it("clears only that line's choices when its dimension changes", async () => {
      ok(
        await update(
          start.map((l) =>
            l.partId === lapis && l.order === 2
              ? { ...l, unit: MaterialUnit.M }
              : l,
          ),
        ),
      );
      expect(await choices()).toEqual([`${upper}:1`, `${lapis}:1`]);
    });

    it("clears a removed line's choices", async () => {
      ok(await update(start.filter((l) => l.partId !== upper)));
      expect(await choices()).toEqual([`${lapis}:1`, `${lapis}:2`]);
      expect(
        await prisma.partToProductGroup.count({
          where: { productGroupId: groupId },
        }),
      ).toBe(2);
    });

    it('clears everything when the lines are emptied', async () => {
      ok(await update([]));
      expect(await choices()).toEqual([]);
    });

    it('leaves lines and choices alone when bomLines is omitted', async () => {
      ok(await gql(UPDATE, { id: groupId, data: { name: 'Runner' } }));
      expect(await choices()).toHaveLength(3);
    });
  });
});
