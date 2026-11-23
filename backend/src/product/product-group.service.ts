import { CsvUploadDto } from '@/file/dto/csv-upload.dto';
import { FileService } from '@/file/file.service';
import { ProductGroup } from '@/models/product-group.model';
import { User } from '@/models/user.model';
import { PrismaService } from '@/prisma/prisma.service';
import { Prisma } from '@/generated/prisma/client';
import { Injectable } from '@nestjs/common';
import * as csv from 'fast-csv';
import { CuttingPartToProductGroupInputDto } from './dto/cutting-part-to-product-group-input.dto';
import { ProductGroupCreateDto } from './dto/product-group-create.dto';
import { ProductGroupGetDto } from './dto/product-group-get.dto';
import { ProductGroupUploadMsrpDto } from './dto/product-group-upload-msrp.dto';
import { ProductGroupUpdateDto } from './dto/product-group-update.dto';
import { SizedPartToProductGroupInputDto } from './dto/sized-part-to-product-group-input.dto';

const GROUP_INCLUDE = {
  productCategory: true,
  cuttingParts: {
    include: { part: true },
    orderBy: [{ part: { order: 'asc' } }, { order: 'asc' }],
  },
  sizedParts: {
    include: { part: true },
    orderBy: [{ part: { order: 'asc' } }, { order: 'asc' }],
  },
} satisfies Prisma.ProductGroupInclude;

type GroupWithBom = Prisma.ProductGroupGetPayload<{
  include: typeof GROUP_INCLUDE;
}>;

// Decimal usage goes out as a fixed 2-place string, like discounts elsewhere.
function toGroupDto(group: GroupWithBom): ProductGroupGetDto {
  return {
    ...group,
    cuttingParts: group.cuttingParts.map((line) => ({
      ...line,
      usage: line.usage.toFixed(2),
    })),
  };
}

// Both BOM line tables are keyed by (productGroupId, partId, order).
interface LineKey {
  partId: number;
  order: number;
}

// (partId, order) is the line's key, so it must not repeat.
function assertUniqueLines(lines: LineKey[]): void {
  const seen = new Set<string>();
  for (const line of lines) {
    const key = `${line.partId}:${line.order}`;
    if (seen.has(key)) {
      throw new Error(`Part ${line.partId} #${line.order} is listed twice.`);
    }
    seen.add(key);
  }
}

// Lines of this group that are NOT in `keep` (all of them when keep is empty).
function linesNotIn(
  productGroupId: number,
  keep: LineKey[],
): Prisma.CuttingPartToProductGroupWhereInput &
  Prisma.SizedPartToProductGroupWhereInput {
  if (keep.length === 0) return { productGroupId };
  return {
    productGroupId,
    NOT: {
      OR: keep.map((line) => ({ partId: line.partId, order: line.order })),
    },
  };
}

@Injectable()
export class ProductGroupService {
  constructor(
    private prisma: PrismaService,
    private fileService: FileService,
  ) {}

  // A part is either cut or bought per size within one model, never both.
  private async assertNoPartInBoth(
    tx: Prisma.TransactionClient,
    cutting: LineKey[],
    sized: LineKey[],
  ): Promise<void> {
    const cutPartIds = new Set(cutting.map((line) => line.partId));
    const conflict = sized.find((line) => cutPartIds.has(line.partId));
    if (!conflict) return;

    const part = await tx.part.findUnique({
      where: { id: conflict.partId },
      select: { name: true },
    });
    throw new Error(
      `"${part?.name ?? conflict.partId}" can't be both a cutting part and a sized part of the same model.`,
    );
  }

  createProductGroup(
    data: ProductGroupCreateDto,
    user: User,
  ): Promise<ProductGroup> {
    const cuttingLines = data.cuttingParts ?? [];
    const sizedLines = data.sizedParts ?? [];
    assertUniqueLines(cuttingLines);
    assertUniqueLines(sizedLines);

    return this.prisma.$transaction(async (tx) => {
      await this.assertNoPartInBoth(tx, cuttingLines, sizedLines);

      return tx.productGroup.create({
        data: {
          skuNumeric: data.skuNumeric,
          productCategoryId: data.productCategoryId,
          name: data.name,
          msrp: data.msrp,
          createdBy: user.id,
          cuttingParts: {
            create: cuttingLines.map((line) => ({
              partId: line.partId,
              order: line.order,
              usage: line.usage,
              usageUnit: line.usageUnit,
            })),
          },
          sizedParts: {
            create: sizedLines.map((line) => ({
              partId: line.partId,
              order: line.order,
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
    const { cuttingParts, sizedParts, ...fields } = data;
    if (cuttingParts) assertUniqueLines(cuttingParts);
    if (sizedParts) assertUniqueLines(sizedParts);

    return this.prisma.$transaction(async (tx) => {
      if (cuttingParts || sizedParts) {
        // A list left out of the payload keeps its stored lines, so check
        // the new list against those.
        const keys = { select: { partId: true, order: true } };
        await this.assertNoPartInBoth(
          tx,
          cuttingParts ??
            (await tx.cuttingPartToProductGroup.findMany({
              where: { productGroupId: id },
              ...keys,
            })),
          sizedParts ??
            (await tx.sizedPartToProductGroup.findMany({
              where: { productGroupId: id },
              ...keys,
            })),
        );
      }

      const group = await tx.productGroup.update({
        where: { id },
        data: { ...fields, updatedBy: user.id },
      });

      if (cuttingParts) {
        await this.syncCuttingParts(tx, id, cuttingParts);
      }
      if (sizedParts) {
        await this.syncSizedParts(tx, id, sizedParts);
      }

      return group;
    });
  }

  // Sized lines carry no data besides their key: drop the missing ones (the
  // FK cascade removes products' choices for them) and add the new ones.
  private async syncSizedParts(
    tx: Prisma.TransactionClient,
    productGroupId: number,
    lines: SizedPartToProductGroupInputDto[],
  ): Promise<void> {
    await tx.sizedPartToProductGroup.deleteMany({
      where: linesNotIn(productGroupId, lines),
    });
    await tx.sizedPartToProductGroup.createMany({
      data: lines.map((line) => ({
        productGroupId,
        partId: line.partId,
        order: line.order,
      })),
      skipDuplicates: true,
    });
  }

  // Lines are matched by (partId, order) and updated in place, so
  // products' material choices survive usage edits. Only lines missing from
  // the input are deleted, and the FK cascade removes the choices made for them.
  private async syncCuttingParts(
    tx: Prisma.TransactionClient,
    productGroupId: number,
    lines: CuttingPartToProductGroupInputDto[],
  ): Promise<void> {
    await tx.cuttingPartToProductGroup.deleteMany({
      where: linesNotIn(productGroupId, lines),
    });

    for (const line of lines) {
      await tx.cuttingPartToProductGroup.upsert({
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
          usage: line.usage,
          usageUnit: line.usageUnit,
        },
        update: { usage: line.usage, usageUnit: line.usageUnit },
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
