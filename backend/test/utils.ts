import { AppModule } from '@/app.module';
import { MaterialUnit } from '@/generated/prisma/client';
import { Role } from '@/models/role.enum';
import { PrismaService } from '@/prisma/prisma.service';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';

// Same global setup as main.ts, minus listening on a port.
export async function createTestApp(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  const app = moduleRef.createNestApplication({ logger: false });
  app.use(cookieParser());
  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));
  await app.init();
  return app;
}

// Empties every table (the env guard has already made sure it's a _test DB).
export async function resetDatabase(prisma: PrismaService): Promise<void> {
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = current_schema() AND tablename <> '_prisma_migrations'`;
  if (!tables.length) return;
  await prisma.$executeRawUnsafe(
    `TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(', ')} RESTART IDENTITY CASCADE`,
  );
}

export interface GqlError {
  message: string;
  extensions?: { code?: string };
}
export interface GqlResult<T> {
  data?: T | null;
  errors?: GqlError[];
}
// Results default to `any`: tests pick fields straight out of the response.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Gql = <T = any>(
  query: string,
  variables?: Record<string, unknown>,
) => Promise<GqlResult<T>>;

// Creates a user at the given clearance and returns a client signed in as them.
export async function signIn(
  app: INestApplication,
  clearanceLevel: number = Role.Planner,
): Promise<Gql> {
  const prisma = app.get(PrismaService);
  const role = await prisma.role.create({
    data: { name: `Level ${clearanceLevel}`, clearanceLevel },
  });
  const user = await prisma.user.create({
    data: {
      email: `level${clearanceLevel}@test.local`,
      password: 'unused',
      firstName: 'Test',
      roleId: role.id,
      isActive: true,
    },
  });
  const token = app.get(JwtService).sign({ sub: user.id });

  return async (query, variables) => {
    const res = await request(app.getHttpServer())
      .post('/graphql')
      .set('Authorization', `Bearer ${token}`)
      .send({ query, variables });
    return res.body;
  };
}

// The data of a result that must have succeeded; fails the test with the
// server's messages otherwise.
export function ok<T>(result: GqlResult<T>): T {
  if (result.errors?.length || !result.data) {
    throw new Error(
      `Expected success, got: ${JSON.stringify(result.errors ?? result)}`,
    );
  }
  return result.data;
}

// The first error of a result that must have failed.
export function failure(result: GqlResult<unknown>): GqlError {
  if (!result.errors?.length) {
    throw new Error(`Expected an error, got: ${JSON.stringify(result.data)}`);
  }
  return result.errors[0];
}

// ---------------------------------------------------------------------------
// Fixtures, written straight to the database: tests exercise the API on top.

export async function makePart(
  prisma: PrismaService,
  name: string,
  order: number,
  isRepeatable = false,
) {
  return prisma.part.create({ data: { name, order, isRepeatable } });
}

export async function makeMaterial(
  prisma: PrismaService,
  name: string,
  unit: MaterialUnit,
  partIds: number[] = [],
) {
  return prisma.material.create({
    data: {
      name,
      unit,
      isPerSize: false,
      materialParts: { create: partIds.map((partId) => ({ partId })) },
    },
  });
}

// A product group (shoe model) with BOM lines, and one colorway of it.
export async function makeGroup(
  prisma: PrismaService,
  skuNumeric: string,
  lines: {
    partId: number;
    order: number;
    quantity: string;
    unit: MaterialUnit;
  }[],
) {
  const category =
    (await prisma.productCategory.findFirst()) ??
    (await prisma.productCategory.create({
      data: { name: 'Sneakers', gender: 'MEN' },
    }));
  return prisma.productGroup.create({
    data: {
      skuNumeric,
      productCategoryId: category.id,
      createdBy: 1,
      bomLines: { create: lines },
    },
  });
}

export async function makeProduct(
  prisma: PrismaService,
  sku: string,
  productGroupId: number,
  materials: { partId: number; order: number; materialId: number }[] = [],
) {
  return prisma.product.create({
    data: {
      sku,
      productGroupId,
      createdBy: 1,
      productMaterials: {
        create: materials.map((m) => ({ ...m, productGroupId })),
      },
    },
  });
}
