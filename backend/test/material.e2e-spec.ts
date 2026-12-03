import { MaterialUnit } from '@/generated/prisma/client';
import { Role } from '@/models/role.enum';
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
  mutation ($data: MaterialCreateDto!) {
    createMaterial(data: $data) { id name unit pricePerUnit isPerSize parts { id name } }
  }`;
const UPDATE = `
  mutation ($id: ID!, $data: MaterialCreateDto!) {
    updateMaterial(id: $id, data: $data) { id name unit isPerSize parts { id } }
  }`;
const DELETE = `mutation ($id: ID!) { deleteMaterial(id: $id) }`;

describe('Materials (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let gql: Gql;
  let upper: { id: number };
  let sole: { id: number };

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    gql = await signIn(app);
    upper = await makePart(prisma, 'Upper Utama', 1);
    sole = await makePart(prisma, 'Sol', 2);
  });

  afterAll(async () => {
    await app.close();
  });

  const input = (over: Record<string, unknown> = {}) => ({
    name: 'K.Mill Black',
    unit: MaterialUnit.SQFT,
    pricePerUnit: 12000,
    isPerSize: false,
    partIds: [String(upper.id)],
    ...over,
  });

  it('creates a material with a trimmed name and its parts', async () => {
    const { createMaterial } = ok(
      await gql(CREATE, {
        data: input({
          name: '  K.Mill Black ',
          partIds: [String(upper.id), String(sole.id), String(upper.id)],
        }),
      }),
    );
    expect(createMaterial).toMatchObject({
      name: 'K.Mill Black',
      unit: 'SQFT',
      pricePerUnit: 12000,
      isPerSize: false,
    });
    expect(createMaterial.parts.map((p: { name: string }) => p.name)).toEqual([
      'Upper Utama',
      'Sol',
    ]);
  });

  it('refuses a duplicate name, also after trimming', async () => {
    ok(await gql(CREATE, { data: input() }));
    const error = failure(
      await gql(CREATE, { data: input({ name: ' K.Mill Black' }) }),
    );
    expect(error.extensions?.code).toBe('DUPLICATE');
    expect(await prisma.material.count()).toBe(1);
  });

  it('requires at least one part', async () => {
    failure(await gql(CREATE, { data: input({ partIds: [] }) }));
    expect(await prisma.material.count()).toBe(0);
  });

  describe('per-size materials', () => {
    it('must use the pair unit on create', async () => {
      const error = failure(
        await gql(CREATE, {
          data: input({ isPerSize: true, unit: MaterialUnit.PIECE }),
        }),
      );
      expect(error.message).toMatch(/pair unit/);
      expect(await prisma.material.count()).toBe(0);

      ok(
        await gql(CREATE, {
          data: input({ isPerSize: true, unit: MaterialUnit.PAIR }),
        }),
      );
    });

    it('must use the pair unit on update', async () => {
      const material = await makeMaterial(
        prisma,
        'Last 40',
        MaterialUnit.PAIR,
        [sole.id],
      );
      const error = failure(
        await gql(UPDATE, {
          id: material.id,
          data: input({
            name: 'Last 40',
            isPerSize: true,
            unit: MaterialUnit.PIECE,
          }),
        }),
      );
      expect(error.message).toMatch(/pair unit/);
      expect(
        (
          await prisma.material.findUniqueOrThrow({
            where: { id: material.id },
          })
        ).unit,
      ).toBe(MaterialUnit.PAIR);
    });
  });

  it('replaces the parts list on update', async () => {
    const material = await makeMaterial(
      prisma,
      'K.Mill Black',
      MaterialUnit.SQFT,
      [upper.id],
    );
    const { updateMaterial } = ok(
      await gql(UPDATE, {
        id: material.id,
        data: input({ partIds: [String(sole.id)] }),
      }),
    );
    expect(updateMaterial.parts).toEqual([{ id: String(sole.id) }]);
  });

  describe('delete', () => {
    it('deletes an unused material with its part links', async () => {
      const material = await makeMaterial(
        prisma,
        'K.Mill Black',
        MaterialUnit.SQFT,
        [upper.id],
      );
      expect(ok(await gql(DELETE, { id: material.id })).deleteMaterial).toBe(
        true,
      );
      expect(await prisma.material.count()).toBe(0);
      expect(await prisma.materialToPart.count()).toBe(0);
    });

    it('is blocked while a product has chosen the material', async () => {
      const material = await makeMaterial(
        prisma,
        'K.Mill Black',
        MaterialUnit.SQFT,
      );
      const group = await makeGroup(prisma, '35401', [
        {
          partId: upper.id,
          order: 1,
          quantity: '1.50',
          unit: MaterialUnit.SQFT,
        },
      ]);
      await makeProduct(prisma, 'M35401-Black', group.id, [
        { partId: upper.id, order: 1, materialId: material.id },
      ]);

      const error = failure(await gql(DELETE, { id: material.id }));
      expect(error.extensions?.code).toBe('IN_USE');
      expect(await prisma.material.count()).toBe(1);
    });
  });

  it('needs planner clearance to create', async () => {
    await resetDatabase(prisma);
    const field = await signIn(app, Role.Field);
    await makePart(prisma, 'Upper Utama', 1);
    failure(await field(CREATE, { data: input({ partIds: ['1'] }) }));
    expect(await prisma.material.count()).toBe(0);
  });
});
