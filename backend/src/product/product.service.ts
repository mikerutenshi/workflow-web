import { Gender } from '@/generated/prisma/enums';
import { Product } from '@/models/product.model';
import { User } from '@/models/user.model';
import { PrismaService } from '@/prisma/prisma.service';
import { Injectable } from '@nestjs/common';
import { ProductCreateDto } from './dto/product-create.dto';
import { ProductUpdateDto } from './dto/product-update.dto';
import { ProductDetailDto } from './dto/product-detail.dto';
import { FileService } from '@/file/file.service';
import { CsvUploadDto } from '@/file/dto/csv-upload.dto';
import { ProductUploadDto } from './dto/product-upload.dto';
import { Prisma } from '@/generated/prisma/client';
import { CuttingMaterialToProductInputDto } from './dto/cutting-material-to-product-input.dto';
import { SizedMaterialToProductInputDto } from './dto/sized-material-to-product-input.dto';
import {
  SIZED_MATERIAL_INCLUDE,
  toSizedMaterialDto,
} from './sized-material.service';

const PRODUCT_DETAIL_INCLUDE = {
  productGroup: {
    include: {
      productCategory: true,
    },
  },
  productColors: {
    include: {
      color: true,
    },
    orderBy: {
      order: 'asc',
    },
  },
  cuttingMaterials: {
    include: { cuttingMaterial: true },
    orderBy: [{ partId: 'asc' }, { order: 'asc' }],
  },
  sizedMaterials: {
    include: { sizedMaterial: { include: SIZED_MATERIAL_INCLUDE } },
    orderBy: [{ partId: 'asc' }, { order: 'asc' }],
  },
} satisfies Prisma.ProductInclude;

type ProductWithDetail = Prisma.ProductGetPayload<{
  include: typeof PRODUCT_DETAIL_INCLUDE;
}>;

function toProductDetailDto(product: ProductWithDetail): ProductDetailDto {
  return {
    ...product,
    sizedMaterials: product.sizedMaterials.map((choice) => ({
      ...choice,
      sizedMaterial: toSizedMaterialDto(choice.sizedMaterial),
    })),
  };
}

interface LineKey {
  partId: number;
  order: number;
}

// A product may only pick materials for BOM lines of its own group. The FK
// can't check that (it only proves the line exists in *some* group), so it's
// checked here, and productGroupId is always taken from the product.
function assertLinesInGroup(
  groupLines: LineKey[],
  lines: LineKey[],
  kind: 'cutting' | 'sized',
): void {
  const valid = new Set(groupLines.map((l) => `${l.partId}:${l.order}`));
  const seen = new Set<string>();

  for (const line of lines) {
    const key = `${line.partId}:${line.order}`;
    if (!valid.has(key)) {
      throw new Error(
        `Part ${line.partId} #${line.order} is not in this product's group ${kind} bill of materials.`,
      );
    }
    if (seen.has(key)) {
      throw new Error(
        `Part ${line.partId} #${line.order} has more than one material.`,
      );
    }
    seen.add(key);
  }
}

const LINE_KEY_SELECT = { partId: true, order: true } as const;

@Injectable()
export class ProductService {
  constructor(
    private prisma: PrismaService,
    private fileService: FileService,
  ) {}

  private async buildCuttingMaterialRows(
    tx: Prisma.TransactionClient,
    productGroupId: number,
    lines: CuttingMaterialToProductInputDto[],
  ) {
    const groupLines = await tx.cuttingPartToProductGroup.findMany({
      where: { productGroupId },
      select: LINE_KEY_SELECT,
    });
    assertLinesInGroup(groupLines, lines, 'cutting');

    return lines.map((line) => ({
      productGroupId,
      partId: line.partId,
      order: line.order,
      cuttingMaterialId: line.cuttingMaterialId,
    }));
  }

  private async buildSizedMaterialRows(
    tx: Prisma.TransactionClient,
    productGroupId: number,
    lines: SizedMaterialToProductInputDto[],
  ) {
    const groupLines = await tx.sizedPartToProductGroup.findMany({
      where: { productGroupId },
      select: LINE_KEY_SELECT,
    });
    assertLinesInGroup(groupLines, lines, 'sized');

    return lines.map((line) => ({
      productGroupId,
      partId: line.partId,
      order: line.order,
      sizedMaterialId: line.sizedMaterialId,
    }));
  }

  createProduct(data: ProductCreateDto, user: User): Promise<Product> {
    return this.prisma.$transaction(async (tx) => {
      let order = 1;

      const cuttingMaterialRows = await this.buildCuttingMaterialRows(
        tx,
        data.productGroupId,
        data.cuttingMaterials ?? [],
      );
      const sizedMaterialRows = await this.buildSizedMaterialRows(
        tx,
        data.productGroupId,
        data.sizedMaterials ?? [],
      );

      const product = await tx.product.create({
        data: {
          sku: data.sku,
          productGroupId: data.productGroupId,
          createdBy: user.id,
          productColors: {
            create: data.colorIds.map((colorId) => ({
              color: { connect: { id: colorId } },
              order: order++,
            })),
          },
          cuttingMaterials: { create: cuttingMaterialRows },
          sizedMaterials: { create: sizedMaterialRows },
        },
      });

      // await tx.productGroup.update({
      //   where: { id: data.productGroupId },
      //   data: {
      //     msrp: data.msrp,
      //   },
      // });

      return product;
    });
  }

  updateProduct(
    id: number,
    data: ProductUpdateDto,
    user: User,
  ): Promise<Product> {
    return this.prisma.$transaction(async (tx) => {
      let order = 1;

      const current = await tx.product.findUniqueOrThrow({
        where: { id },
        select: { productGroupId: true },
      });
      const productGroupId = data.productGroupId ?? current.productGroupId;
      const groupChanged = productGroupId !== current.productGroupId;

      // Omitted = keep current choices, unless the product moved to another
      // group: the old group's lines no longer apply, so the choices are cleared.
      let sizedMaterials:
        | Prisma.SizedMaterialToProductUpdateManyWithoutProductNestedInput
        | undefined;
      if (data.sizedMaterials) {
        sizedMaterials = {
          deleteMany: {},
          create: await this.buildSizedMaterialRows(
            tx,
            productGroupId,
            data.sizedMaterials,
          ),
        };
      } else if (groupChanged) {
        sizedMaterials = { deleteMany: {} };
      }

      let cuttingMaterials:
        | Prisma.CuttingMaterialToProductUpdateManyWithoutProductNestedInput
        | undefined;
      if (data.cuttingMaterials) {
        cuttingMaterials = {
          deleteMany: {},
          create: await this.buildCuttingMaterialRows(
            tx,
            productGroupId,
            data.cuttingMaterials,
          ),
        };
      } else if (groupChanged) {
        cuttingMaterials = { deleteMany: {} };
      }

      const product = await tx.product.update({
        where: { id },
        data: {
          sku: data.sku,
          productGroupId: data.productGroupId,
          updatedBy: user.id,
          productColors: {
            deleteMany: { productId: id },
            create: data.colorIds?.map((colorId) => ({
              color: { connect: { id: colorId } },
              order: order++,
            })),
          },
          cuttingMaterials,
          sizedMaterials,
        },
      });

      // await tx.productGroup.update({
      //   where: { id: data.productGroupId },
      //   data: {
      //     msrp: data.msrp,
      //   },
      // });

      return product;
    });
  }

  async getProducts(): Promise<ProductDetailDto[]> {
    const products = await this.prisma.product.findMany({
      include: PRODUCT_DETAIL_INCLUDE,
      orderBy: [{ productGroup: { skuNumeric: 'asc' } }, { sku: 'asc' }],
    });
    return products.map(toProductDetailDto);
  }

  async getProduct(id: number): Promise<ProductDetailDto> {
    const result = await this.prisma.product.findUnique({
      where: {
        id: id,
      },
      include: PRODUCT_DETAIL_INCLUDE,
    });

    if (!result) {
      throw new Error(`Product with ID ${id} not found.`);
    }
    return toProductDetailDto(result);
  }

  async deleteProduct(id: number): Promise<boolean> {
    await this.prisma.product.delete({
      where: {
        id: id,
      },
    });
    return true;
  }

  async downloadProducts(): Promise<string> {
    const products = await this.prisma.product.findMany({
      include: {
        productGroup: {
          include: {
            productCategory: true,
          },
        },
        productColors: {
          include: { color: true },
          orderBy: {
            order: 'asc',
          },
        },
      },
      where: {
        productGroup: { productCategory: { gender: Gender.MEN } },
      },
      orderBy: {
        sku: 'asc',
      },
    });

    const flatProducts = products.map((product) => ({
      id: product.id,
      sku: product.sku,
      skuRemake: `${product.sku.substring(0, product.sku.indexOf('-'))},${product.productColors.map((color) => color.color.name).join('/')}`,
      skuNumeric: product.productGroup.skuNumeric,
      gender: product.productGroup.productCategory.gender,
      msrp: product.productGroup.msrp,
    }));

    return await this.fileService.downloadObjects('products.csv', flatProducts);
  }

  async uploadNewProducts(data: CsvUploadDto, user: User): Promise<boolean> {
    const rows: ProductCreateDto[] = await this.fileService.readObjects<
      ProductUploadDto,
      ProductCreateDto
    >(data, (row) => {
      const product: ProductCreateDto = {
        sku: row.sku,
        productGroupId: row.productGroupId,
        colorIds: [],
      };
      if (row.colorId1) product.colorIds.push(row.colorId1);
      if (row.colorId2) product.colorIds.push(row.colorId2);
      if (row.colorId3) product.colorIds.push(row.colorId3);
      if (row.colorId4) product.colorIds.push(row.colorId4);

      return product;
    });

    await this.prisma.$transaction(async (tx) => {
      for (const [index, row] of rows.entries()) {
        try {
          const validatedRow = await this.fileService.validateDto(
            ProductCreateDto,
            row,
          );
          const dup = await tx.product.findUnique({
            where: { sku: validatedRow.sku },
          });
          if (!dup) {
            let order = 1;
            await tx.product.create({
              data: {
                sku: validatedRow.sku,
                productGroupId: validatedRow.productGroupId,
                createdBy: user.id,
                productColors: {
                  create: validatedRow.colorIds.map((colorId) => ({
                    color: { connect: { id: colorId } },
                    order: order++,
                  })),
                },
              },
            });
          }
        } catch (err) {
          const message =
            err instanceof Error
              ? err.message
              : typeof err === 'string'
                ? err
                : JSON.stringify(err);
          console.error(`Error processing CSV row ${index + 1}:`, {
            row,
            error: err,
          });
          throw new Error(
            `Error processing CSV row ${index + 1}: ${message ?? 'Unknown error'}`,
          );
        }
      }
    });
    return true;
  }
}
