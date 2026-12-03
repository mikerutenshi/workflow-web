import { MaterialUnit } from '@/generated/prisma/client';
import { PrismaService } from '@/prisma/prisma.service';
import { INestApplication } from '@nestjs/common';
import {
  createTestApp,
  failure,
  Gql,
  makeGroup,
  makePart,
  ok,
  resetDatabase,
  signIn,
} from './utils';

const CREATE = `
  mutation ($data: PartCreateDto!) {
    createPart(data: $data) { id name order isRepeatable }
  }`;
const UPDATE = `
  mutation ($id: ID!, $data: PartCreateDto!) {
    updatePart(id: $id, data: $data) { id name order isRepeatable }
  }`;
const DELETE = `mutation ($id: ID!) { deletePart(id: $id) }`;

describe('Parts (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let gql: Gql;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    gql = await signIn(app);
    await makePart(prisma, 'Upper Utama', 1);
    await makePart(prisma, 'Lapis', 2, true);
    await makePart(prisma, 'Sol', 3);
  });

  afterAll(async () => {
    await app.close();
  });

  // Names in position order, with the order numbers checked to be 1..n.
  async function names(): Promise<string[]> {
    const parts = await prisma.part.findMany({ orderBy: { order: 'asc' } });
    expect(parts.map((p) => p.order)).toEqual(parts.map((_, i) => i + 1));
    return parts.map((p) => p.name);
  }

  const idOf = async (name: string) =>
    (await prisma.part.findUniqueOrThrow({ where: { name } })).id;

  describe('positions stay 1..n', () => {
    it('puts a new part without a position at the end', async () => {
      const { createPart } = ok(await gql(CREATE, { data: { name: 'Last' } }));
      expect(createPart).toMatchObject({ order: 4, isRepeatable: false });
      expect(await names()).toEqual(['Upper Utama', 'Lapis', 'Sol', 'Last']);
    });

    it('inserts a new part at a position and shifts the rest', async () => {
      ok(await gql(CREATE, { data: { name: 'Mata Itik', order: 2 } }));
      expect(await names()).toEqual([
        'Upper Utama',
        'Mata Itik',
        'Lapis',
        'Sol',
      ]);
    });

    it('moves a part on update', async () => {
      const id = await idOf('Sol');
      ok(await gql(UPDATE, { id, data: { name: 'Sol', order: 1 } }));
      expect(await names()).toEqual(['Sol', 'Upper Utama', 'Lapis']);
    });

    it('keeps the position when none is given on update', async () => {
      const id = await idOf('Lapis');
      const { updatePart } = ok(
        await gql(UPDATE, { id, data: { name: 'Lapis Dalam' } }),
      );
      expect(updatePart).toMatchObject({ order: 2, isRepeatable: true });
      expect(await names()).toEqual(['Upper Utama', 'Lapis Dalam', 'Sol']);
    });

    it('closes the gap after a delete', async () => {
      ok(await gql(DELETE, { id: await idOf('Upper Utama') }));
      expect(await names()).toEqual(['Lapis', 'Sol']);
    });
  });

  describe('delete', () => {
    it('is blocked while a shoe group lists the part, and nothing moves', async () => {
      const upper = await idOf('Upper Utama');
      await makeGroup(prisma, '35401', [
        { partId: upper, order: 1, quantity: '1.00', unit: MaterialUnit.SQFT },
      ]);
      const error = failure(await gql(DELETE, { id: upper }));
      expect(error.extensions?.code).toBe('IN_USE');
      expect(await names()).toEqual(['Upper Utama', 'Lapis', 'Sol']);
    });
  });

  describe('isRepeatable', () => {
    it('can be turned off while each group lists the part once', async () => {
      const lapis = await idOf('Lapis');
      await makeGroup(prisma, '35401', [
        { partId: lapis, order: 1, quantity: '1.00', unit: MaterialUnit.SQFT },
      ]);
      const { updatePart } = ok(
        await gql(UPDATE, {
          id: lapis,
          data: { name: 'Lapis', isRepeatable: false },
        }),
      );
      expect(updatePart.isRepeatable).toBe(false);
    });

    it('cannot be turned off while a group lists the part twice', async () => {
      const lapis = await idOf('Lapis');
      await makeGroup(prisma, '35401', [
        { partId: lapis, order: 1, quantity: '1.00', unit: MaterialUnit.SQFT },
        { partId: lapis, order: 2, quantity: '0.50', unit: MaterialUnit.SQFT },
      ]);
      const error = failure(
        await gql(UPDATE, {
          id: lapis,
          data: { name: 'Lapis Baru', isRepeatable: false },
        }),
      );
      expect(error.message).toMatch(/1 shoe group\(s\).*more than one Lapis/);
      const part = await prisma.part.findUniqueOrThrow({
        where: { id: lapis },
      });
      expect(part).toMatchObject({ name: 'Lapis', isRepeatable: true });
    });
  });
});
