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
import { unitDimension } from '@/utils/material-unit.util';
import { MaterialToProductInputDto } from './dto/material-to-product-input.dto';
import { MATERIAL_INCLUDE, toMaterialDto } from './material.service';

const PRODUCT_DETAIL_INCLUDE = {
  productGroup: {
    include: {
      productCategory: true,
      _count: { select: { bomLines: true } },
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
  productMaterials: {
    include: { material: { include: MATERIAL_INCLUDE } },
    orderBy: [{ partId: 'asc' }, { order: 'asc' }],
  },
} satisfies Prisma.ProductInclude;

type ProductWithDetail = Prisma.ProductGetPayload<{
  include: typeof PRODUCT_DETAIL_INCLUDE;
}>;

function toProductDetailDto(product: ProductWithDetail): ProductDetailDto {
  const { productMaterials, productGroup, ...rest } = product;
  const { _count, ...group } = productGroup;
  return {
    ...rest,
    productGroup: group,
    // A choice can only exist for a line of the shoe's own group (composite
    // FK), so filled never exceeds required.
    materialsRequired: _count.bomLines,
    materialsFilled: productMaterials.length,
    materials: productMaterials.map((choice) => ({
      ...choice,
      material: toMaterialDto(choice.material),
    })),
  };
}

@Injectable()
export class ProductService {
  constructor(
    private prisma: PrismaService,
    private fileService: FileService,
  ) {}

  // A product may only pick materials for BOM lines of its own group (the FK
  // only proves the line exists in *some* group), and a material must share
  // the line's dimension (a ft² line can't take a material sold by the metre).
  // productGroupId is always taken from the product.
  private async buildMaterialRows(
    tx: Prisma.TransactionClient,
    productGroupId: number,
    lines: MaterialToProductInputDto[],
  ) {
    const groupLines = await tx.partToProductGroup.findMany({
      where: { productGroupId },
      select: {
        partId: true,
        order: true,
        unit: true,
        part: { select: { name: true } },
      },
    });
    const materials = await tx.material.findMany({
      where: { id: { in: lines.map((l) => l.materialId) } },
      select: { id: true, name: true, unit: true },
    });

    const seen = new Set<string>();
    for (const line of lines) {
      const key = `${line.partId}:${line.order}`;
      const groupLine = groupLines.find(
        (g) => g.partId === line.partId && g.order === line.order,
      );
      if (!groupLine) {
        throw new Error(
          `Part ${line.partId} #${line.order} is not in this product's group bill of materials.`,
        );
      }
      if (seen.has(key)) {
        throw new Error(
          `${groupLine.part.name} #${line.order} has more than one material.`,
        );
      }
      seen.add(key);
      const material = materials.find((m) => m.id === line.materialId);
      if (!material) continue; // a missing id is reported by the FK
      if (unitDimension(material.unit) !== unitDimension(groupLine.unit)) {
        throw new Error(
          `"${material.name}" is measured by ${unitDimension(material.unit)}, but ${groupLine.part.name} #${line.order} is measured by ${unitDimension(groupLine.unit)}.`,
        );
      }
    }

    return lines.map((line) => ({
      productGroupId,
      partId: line.partId,
      order: line.order,
      materialId: line.materialId,
    }));
  }

  createProduct(data: ProductCreateDto, user: User): Promise<Product> {
    return this.prisma.$transaction(async (tx) => {
      let order = 1;

      const materialRows = await this.buildMaterialRows(
        tx,
        data.productGroupId,
        data.materials ?? [],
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
          productMaterials: { create: materialRows },
        },
      });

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

      // Omitted = keep current choices, unless the product moved to another
      // group: the old group's lines no longer apply, so the choices are cleared.
      let productMaterials:
        | Prisma.MaterialToProductUpdateManyWithoutProductNestedInput
        | undefined;
      if (data.materials) {
        productMaterials = {
          deleteMany: {},
          create: await this.buildMaterialRows(
            tx,
            productGroupId,
            data.materials,
          ),
        };
      } else if (productGroupId !== current.productGroupId) {
        productMaterials = { deleteMany: {} };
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
          productMaterials,
        },
      });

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
