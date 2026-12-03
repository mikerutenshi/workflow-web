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
  mutation ($data: ProductCreateDto!) { createProduct(data: $data) { id } }`;
const UPDATE = `
  mutation ($id: ID!, $data: ProductUpdateDto!) {
    updateProduct(id: $id, data: $data) { id }
  }`;
const GET = `
  query ($id: ID!) {
    getProduct(id: $id) {
      materialsRequired
      materialsFilled
      materials { partId order material { name } }
    }
  }`;

describe('Product material choices (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let gql: Gql;
  let upper: number;
  let sole: number;
  let leather: number; // SQFT, area
  let thread: number; // M, length
  let rubber: number; // PAIR, count
  let groupId: number;
  let otherGroupId: number;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    gql = await signIn(app);
    upper = (await makePart(prisma, 'Upper Utama', 1)).id;
    sole = (await makePart(prisma, 'Sol', 2)).id;
    leather = (await makeMaterial(prisma, 'K.Mill Black', MaterialUnit.SQFT))
      .id;
    thread = (await makeMaterial(prisma, 'Benang', MaterialUnit.M)).id;
    rubber = (await makeMaterial(prisma, 'TPR Black', MaterialUnit.PAIR)).id;
    groupId = (
      await makeGroup(prisma, '35401', [
        { partId: upper, order: 1, quantity: '1.50', unit: MaterialUnit.M2 },
        { partId: sole, order: 1, quantity: '1', unit: MaterialUnit.PIECE },
      ])
    ).id;
    otherGroupId = (
      await makeGroup(prisma, '35402', [
        { partId: upper, order: 1, quantity: '2', unit: MaterialUnit.SQFT },
      ])
    ).id;
  });

  afterAll(async () => {
    await app.close();
  });

  const choice = (partId: number, order: number, materialId: number) => ({
    partId: String(partId),
    order,
    materialId: String(materialId),
  });

  const create = (materials: ReturnType<typeof choice>[]) =>
    gql(CREATE, {
      data: {
        sku: 'M35401-Black',
        productGroupId: String(groupId),
        colorIds: [],
        materials,
      },
    });

  it('saves choices that fit the dimension of each line', async () => {
    // SQFT material on an M2 line, PAIR on a PIECE line: same dimensions.
    const { createProduct } = ok(
      await create([choice(upper, 1, leather), choice(sole, 1, rubber)]),
    );
    const { getProduct } = ok(await gql(GET, { id: createProduct.id }));
    expect(getProduct).toMatchObject({
      materialsRequired: 2,
      materialsFilled: 2,
    });
    expect(
      getProduct.materials.map(
        (m: { material: { name: string } }) => m.material.name,
      ),
    ).toEqual(['K.Mill Black', 'TPR Black']);
  });

  it('refuses a material from another dimension', async () => {
    const error = failure(await create([choice(upper, 1, thread)]));
    expect(error.message).toBe(
      '"Benang" is measured by length, but Upper Utama #1 is measured by area.',
    );
    expect(await prisma.product.count()).toBe(0);
  });

  it("refuses a line that isn't in the product's own group", async () => {
    // Sol #1 exists only in 35401; Upper #2 exists nowhere.
    const onOther = await gql(CREATE, {
      data: {
        sku: 'M35402-Black',
        productGroupId: String(otherGroupId),
        colorIds: [],
        materials: [choice(sole, 1, rubber)],
      },
    });
    expect(failure(onOther).message).toMatch(/not in this product's group/);
    expect(failure(await create([choice(upper, 2, leather)])).message).toMatch(
      /not in this product's group/,
    );
    expect(await prisma.product.count()).toBe(0);
  });

  it('refuses two materials for one line', async () => {
    const error = failure(
      await create([choice(upper, 1, leather), choice(upper, 1, leather)]),
    );
    expect(error.message).toBe('Upper Utama #1 has more than one material.');
  });

  it('allows a product with no choices yet', async () => {
    const { createProduct } = ok(await create([]));
    const { getProduct } = ok(await gql(GET, { id: createProduct.id }));
    expect(getProduct).toMatchObject({
      materialsRequired: 2,
      materialsFilled: 0,
    });
  });

  describe('update', () => {
    let productId: number;

    beforeEach(async () => {
      productId = (
        await makeProduct(prisma, 'M35401-Black', groupId, [
          { partId: upper, order: 1, materialId: leather },
          { partId: sole, order: 1, materialId: rubber },
        ])
      ).id;
    });

    const count = () =>
      prisma.materialToProduct.count({ where: { productId } });

    it('keeps choices when materials is omitted', async () => {
      ok(await gql(UPDATE, { id: productId, data: { sku: 'M35401-Navy' } }));
      expect(await count()).toBe(2);
    });

    it('replaces choices when materials is given', async () => {
      ok(
        await gql(UPDATE, {
          id: productId,
          data: { materials: [choice(sole, 1, rubber)] },
        }),
      );
      expect(await count()).toBe(1);
    });

    it('clears choices when the product moves to another group', async () => {
      ok(
        await gql(UPDATE, {
          id: productId,
          data: { productGroupId: String(otherGroupId) },
        }),
      );
      expect(await count()).toBe(0);
    });

    it('checks new choices against the new group', async () => {
      // Sol #1 is only in the old group.
      const error = failure(
        await gql(UPDATE, {
          id: productId,
          data: {
            productGroupId: String(otherGroupId),
            materials: [choice(sole, 1, rubber)],
          },
        }),
      );
      expect(error.message).toMatch(/not in this product's group/);
      expect(await count()).toBe(2);
      const product = await prisma.product.findUniqueOrThrow({
        where: { id: productId },
      });
      expect(product.productGroupId).toBe(groupId);
    });
  });
});
