import { CsvUploadDto } from '@/file/dto/csv-upload.dto';
import { FileService } from '@/file/file.service';
import { ProductGroup } from '@/models/product-group.model';
import { User } from '@/models/user.model';
import { PrismaService } from '@/prisma/prisma.service';
import { Prisma } from '@/generated/prisma/client';
import { unitDimension } from '@/utils/material-unit.util';
import { Injectable } from '@nestjs/common';
import { PartToProductGroupInputDto } from './dto/part-to-product-group-input.dto';
import { ProductGroupCreateDto } from './dto/product-group-create.dto';
import { ProductGroupGetDto } from './dto/product-group-get.dto';
import { ProductGroupUploadMsrpDto } from './dto/product-group-upload-msrp.dto';
import { ProductGroupUpdateDto } from './dto/product-group-update.dto';

const GROUP_INCLUDE = {
  productCategory: true,
  bomLines: {
    include: { part: true },
    orderBy: [{ part: { order: 'asc' } }, { order: 'asc' }],
  },
} satisfies Prisma.ProductGroupInclude;

type GroupWithBom = Prisma.ProductGroupGetPayload<{
  include: typeof GROUP_INCLUDE;
}>;

// Decimal quantities go out as fixed 2-place strings, like discounts elsewhere.
function toGroupDto(group: GroupWithBom): ProductGroupGetDto {
  return {
    ...group,
    bomLines: group.bomLines.map((line) => ({
      ...line,
      quantity: line.quantity.toFixed(2),
    })),
  };
}

// (partId, order) is a BOM line's key, so it must not repeat.
function assertUniqueLines(lines: PartToProductGroupInputDto[]): void {
  const seen = new Set<string>();
  for (const line of lines) {
    const key = `${line.partId}:${line.order}`;
    if (seen.has(key)) {
      throw new Error(`Part ${line.partId} #${line.order} is listed twice.`);
    }
    seen.add(key);
  }
}

// A part that isn't repeatable may appear on one line only (one outsole per
// pair). Checked against the parts' current flags, inside the transaction.
async function assertRepeatableParts(
  tx: Prisma.TransactionClient,
  lines: PartToProductGroupInputDto[],
): Promise<void> {
  const counts = new Map<number, number>();
  for (const line of lines) {
    counts.set(line.partId, (counts.get(line.partId) ?? 0) + 1);
  }
  const repeated = [...counts].filter(([, n]) => n > 1).map(([id]) => id);
  if (!repeated.length) return;
  const single = await tx.part.findFirst({
    where: { id: { in: repeated }, isRepeatable: false },
    select: { name: true },
  });
  if (single) {
    throw new Error(`A shoe group can have only one ${single.name} line.`);
  }
}

@Injectable()
export class ProductGroupService {
  constructor(
    private prisma: PrismaService,
    private fileService: FileService,
  ) {}

  createProductGroup(
    data: ProductGroupCreateDto,
    user: User,
  ): Promise<ProductGroup> {
    const lines = data.bomLines ?? [];
    assertUniqueLines(lines);

    return this.prisma.$transaction(async (tx) => {
      await assertRepeatableParts(tx, lines);
      return tx.productGroup.create({
        data: {
          skuNumeric: data.skuNumeric,
          productCategoryId: data.productCategoryId,
          name: data.name,
          msrp: data.msrp,
          createdBy: user.id,
          bomLines: {
            create: lines.map((line) => ({
              partId: line.partId,
              order: line.order,
              quantity: line.quantity,
              unit: line.unit,
            })),
          },
        },
      });
    });
  }

  updateProductGroup(
    id: number,
    data: ProductGroupUpdateDto,
    user: User,
  ): Promise<ProductGroup> {
    const { bomLines, ...fields } = data;
    if (bomLines) assertUniqueLines(bomLines);

    return this.prisma.$transaction(async (tx) => {
      const group = await tx.productGroup.update({
        where: { id },
        data: { ...fields, updatedBy: user.id },
      });
      if (bomLines) {
        await assertRepeatableParts(tx, bomLines);
        await this.syncBomLines(tx, id, bomLines);
      }
      return group;
    });
  }

  // Lines are matched by (partId, order) and updated in place, so products'
  // material choices survive quantity edits. Lines missing from the input are
  // deleted, and the FK cascade removes the choices made for them.
  private async syncBomLines(
    tx: Prisma.TransactionClient,
    productGroupId: number,
    lines: PartToProductGroupInputDto[],
  ): Promise<void> {
    await tx.partToProductGroup.deleteMany({
      where:
        lines.length === 0
          ? { productGroupId }
          : {
              productGroupId,
              NOT: {
                OR: lines.map((l) => ({ partId: l.partId, order: l.order })),
              },
            },
    });

    // A line switched to another dimension (say ft² → m, or m → pieces) no
    // longer fits the materials products picked for it: clear those choices.
    const existing = await tx.partToProductGroup.findMany({
      where: { productGroupId },
      select: { partId: true, order: true, unit: true },
    });
    for (const line of lines) {
      const before = existing.find(
        (e) => e.partId === line.partId && e.order === line.order,
      );
      if (before && unitDimension(before.unit) !== unitDimension(line.unit)) {
        await tx.materialToProduct.deleteMany({
          where: { productGroupId, partId: line.partId, order: line.order },
        });
      }
    }

    for (const line of lines) {
      await tx.partToProductGroup.upsert({
        where: {
          productGroupId_partId_order: {
            productGroupId,
            partId: line.partId,
            order: line.order,
          },
        },
        create: {
          productGroupId,
          partId: line.partId,
          order: line.order,
          quantity: line.quantity,
          unit: line.unit,
        },
        update: { quantity: line.quantity, unit: line.unit },
      });
    }
  }

  async getProductGroups(): Promise<ProductGroupGetDto[]> {
    const groups = await this.prisma.productGroup.findMany({
      include: GROUP_INCLUDE,
      orderBy: {
        skuNumeric: 'asc',
      },
    });
    return groups.map(toGroupDto);
  }

  async getProductGroup(id: number): Promise<ProductGroupGetDto> {
    const result = await this.prisma.productGroup.findUnique({
      where: {
        id: id,
      },
      include: GROUP_INCLUDE,
    });

    if (!result) {
      throw new Error(`Product group with ID ${id} not found.`);
    }
    return toGroupDto(result);
  }

  async deleteProductGroup(id: number): Promise<boolean> {
    const productGroup = await this.prisma.productGroup.delete({
      where: { id },
    });

    if (!productGroup)
      throw Error(`Delete product group with ID ${id} failed.`);

    return true;
  }

  async downloadProductGroups(): Promise<string> {
    const groups = await this.prisma.productGroup.findMany();
    return await this.fileService.downloadObjects('product-groups.csv', groups);
  }

  async uploadProductGroupMsrps(
    data: CsvUploadDto,
    user: User,
  ): Promise<boolean> {
    const rows =
      await this.fileService.readObjects<ProductGroupUploadMsrpDto>(data);
    const validateRows = await Promise.all(
      rows.map(
        async (row) =>
          await this.fileService.validateDto(ProductGroupUploadMsrpDto, row),
      ),
    );

    await this.prisma.$transaction(
      validateRows
        .filter((row) => row.msrp)
        .map((row) =>
          this.prisma.productGroup.update({
            where: { id: Number(row.id) },
            data: { msrp: Number(row.msrp), updatedBy: user.id },
          }),
        ),
    );

    return true;
  }

  async uploadNewProductGroups(
    data: CsvUploadDto,
    user: User,
  ): Promise<boolean> {
    const rows =
      await this.fileService.readObjects<ProductGroupCreateDto>(data);

    const validateRows = await Promise.all(
      rows.map(
        async (row) =>
          await this.fileService.validateDto(ProductGroupCreateDto, row),
      ),
    );

    await this.prisma.productGroup.createMany({
      // BOM lines aren't part of the CSV format; set them in the form.
      data: validateRows.map((row) => ({
        skuNumeric: row.skuNumeric,
        productCategoryId: row.productCategoryId,
        name: row.name,
        msrp: row.msrp,
        createdBy: user.id,
      })),
      skipDuplicates: true,
    });

    return true;
  }
}
