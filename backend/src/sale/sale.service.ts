import { Prisma, TxType } from '@/generated/prisma/client';
import { InvProductService } from '@/inventory/inv-product.service';
import { InvTxService } from '@/inventory/inv-tx.service';
import { Operation } from '@/models/operation.enum';
import { Sale } from '@/models/sale.model';
import { User } from '@/models/user.model';
import { PrismaService } from '@/prisma/prisma.service';
import { generateId } from '@/utils/functions.util';
import {
  assertExpectedPrice,
  priceForInvProduct,
} from '@/utils/price-formula.util';
import { withUniqueRetry } from '@/utils/prisma-error.util';
import { Injectable } from '@nestjs/common';
import dayjs from 'dayjs';

import { SaleCreateDto } from './dto/sale-create.dto';
import { SaleDto } from './dto/sale.dto';
import { SalePerformanceDto } from './dto/sale-performance-dto';

// Decimals go out as fixed strings. Lines saved before prices were stored
// have no discounts (NULL) until the backfill script fills them.
function toSaleItemModel<
  T extends { discounts: Prisma.Decimal[] | null; price: number | null },
>(item: T) {
  return {
    ...item,
    discounts: (item.discounts ?? []).map((d) => d.toFixed(4)),
  };
}

@Injectable()
export class SaleService {
  constructor(
    private prisma: PrismaService,
    private invProductService: InvProductService,
    private invTxService: InvTxService,
  ) {}

  // The server assigns the sale number and freezes each line's price, like a
  // purchase order. A clash on the number (two saves in the same instant)
  // reruns the whole save with the next number.
  createSale(data: SaleCreateDto, user: User): Promise<Sale> {
    return withUniqueRetry(() =>
      this.prisma.$transaction(async (tx) => {
        const saleNo = await this.nextSaleNo(tx, data.date);
        const prices = await this.priceSaleItems(tx, data.saleItems);

        const saleResult = await tx.sale.create({
          data: {
            saleNo,
            date: data.date,
            createdBy: user.id,
            saleItems: {
              create: data.saleItems.map((item, i) => ({
                invProduct: {
                  connect: {
                    invId_productId: {
                      invId: item.invId,
                      productId: item.productId,
                    },
                  },
                },
                price: prices[i].price,
                discounts: prices[i].discounts,
                saleItemSizes: {
                  create: item.saleItemSizes.map((size) => ({
                    size: {
                      connect: { id: size.sizeId },
                    },
                    quantity: size.quantity,
                  })),
                },
              })),
            },
          },
          include: {
            saleItems: {
              include: {
                saleItemSizes: {
                  include: { size: true },
                  orderBy: [{ sizeId: 'asc' }],
                },
              },
            },
          },
        });

        for (const item of data.saleItems) {
          await this.invProductService.decrementInvProductOp(
            item.invId,
            item.productId,
            item.saleItemSizes,
            tx,
          );

          await this.invTxService.createInvTxOp(
            {
              invId: item.invId,
              productId: item.productId,
              txNo: saleResult.saleNo,
              type: TxType.SALE,
              saleId: saleResult.id,
              createdBy: user.id,
              invTxSizes: item.saleItemSizes.map((size) => ({
                sizeId: size.sizeId,
                quantity: -size.quantity,
              })),
            },
            tx,
          );
        }

        return {
          ...saleResult,
          saleItems: saleResult.saleItems.map(toSaleItemModel),
        };
      }),
    );
  }

  // Each line's store price and discounts as of now, checked against the
  // price the form showed.
  private async priceSaleItems(
    tx: Prisma.TransactionClient,
    items: SaleCreateDto['saleItems'],
  ) {
    const priced: { price: number | null; discounts: Prisma.Decimal[] }[] = [];
    for (const item of items) {
      const invProduct = await tx.invToProduct.findUnique({
        where: {
          invId_productId: { invId: item.invId, productId: item.productId },
        },
        include: {
          product: { include: { productGroup: true } },
          inventory: { include: { priceFormula: true } },
        },
      });
      if (!invProduct) {
        throw new Error(
          `Product ${item.productId} isn't in inventory ${item.invId}.`,
        );
      }
      const price = priceForInvProduct(invProduct, invProduct.inventory);
      assertExpectedPrice(invProduct.product.sku, item.expectedPrice, price);
      priced.push({ price, discounts: invProduct.discounts });
    }
    return priced;
  }

  async deleteSale(id: number): Promise<boolean> {
    await this.prisma.$transaction(async (tx) => {
      // const saleItems = await tx.saleItem.findMany({
      //   where: { saleId: id },
      //   include: { saleItemSizes: true },
      // });

      const sale = await tx.sale.findUnique({
        where: { id },
        include: {
          saleItems: {
            include: {
              saleItemSizes: {
                include: { size: true },
                orderBy: [{ sizeId: 'asc' }],
              },
            },
          },
        },
      });

      if (sale) {
        for (const item of sale.saleItems) {
          await this.invProductService.incrementInvProductOp(
            item.invId,
            item.productId,
            item.saleItemSizes,
            tx,
          );
          await this.invTxService.createInvTxOp(
            {
              invId: item.invId,
              productId: item.productId,
              txNo: sale.saleNo,
              type: TxType.REVERSION,
              createdBy: sale.createdBy,
              invTxSizes: item.saleItemSizes.map((size) => ({
                sizeId: size.sizeId,
                quantity: size.quantity,
              })),
            },
            tx,
          );
        }

        await tx.sale.delete({
          where: {
            id: id,
          },
        });
      }
    });
    return true;
  }

  getSales(
    invId?: number,
    startDate?: Date,
    endDate?: Date,
  ): Promise<SaleDto[]> {
    return this.prisma.sale
      .findMany({
        where: {
          saleItems: {
            some: {
              invId,
            },
          },
          date:
            startDate && endDate ? { gte: startDate, lte: endDate } : undefined,
        },
        include: {
          saleItems: {
            include: {
              saleItemSizes: {
                include: { size: true },
                orderBy: [{ sizeId: 'asc' }],
              },
              invProduct: { include: { inventory: true } },
            },
          },
        },
        orderBy: [{ saleNo: 'desc' }],
      })
      .then((sales) =>
        sales.map((sale) => ({
          ...sale,
          saleItems: sale.saleItems.map(({ invProduct, ...item }) => ({
            ...toSaleItemModel(item),
            inventory: invProduct.inventory,
          })),
        })),
      );
  }

  async getSale(id: number): Promise<SaleDto> {
    const sale = await this.prisma.sale.findUnique({
      where: { id },
      include: {
        saleItems: {
          include: {
            saleItemSizes: {
              include: { size: true },
              orderBy: [{ sizeId: 'asc' }],
            },
            invProduct: { include: { inventory: true } },
          },
        },
      },
    });

    if (!sale) {
      throw new Error(`Sale with ID ${id} not found.`);
    }

    return {
      ...sale,
      saleItems: sale.saleItems.map(({ invProduct, ...item }) => ({
        ...toSaleItemModel(item),
        inventory: invProduct.inventory,
      })),
    };
  }

  // A preview for the form; createSale assigns the real one.
  generateSaleNo(date: Date): Promise<string> {
    return this.nextSaleNo(this.prisma, date);
  }

  private async nextSaleNo(
    db: Prisma.TransactionClient,
    date: Date,
  ): Promise<string> {
    const prefix = `${Operation.Sale}-${dayjs.tz(date).format('YYMMDD')}-`;

    const lastSale = await db.sale.findFirst({
      orderBy: { saleNo: 'desc' },
      where: { saleNo: { startsWith: prefix } },
    });
    const lastSaleNo = lastSale?.saleNo;

    return generateId(Operation.Sale, lastSaleNo, date);
  }

  async getSalesPerformance(
    startDate: Date,
    endDate: Date,
    invId?: number,
  ): Promise<SalePerformanceDto[]> {
    const invIdFilter =
      invId !== undefined
        ? Prisma.sql`AND si."invId" = ${invId}`
        : Prisma.empty;

    const rows = await this.prisma.$queryRaw<SalePerformanceDto[]>`
      SELECT
        si."productId",
        p."sku",
        pg."name" AS "productGroupName",
        pc."name" AS "productCategoryName",
        pc."gender",
        SUM(sis.quantity)::int AS "totalQuantity",
        -- Net value: pairs × frozen price × each discount in turn. A line
        -- without a price (no MSRP) adds nothing.
        ROUND(SUM(
          sis.quantity * COALESCE(si.price, 0) * COALESCE(
            (SELECT EXP(SUM(LN(1 - d))) FROM unnest(si.discounts) d), 1)
        ))::float8 AS "totalAmount"
      FROM "SaleItemToSize" sis
      JOIN "SaleItem" si
        ON si.id = sis."saleItemId"
      JOIN "Product" p
        ON p.id = si."productId"
      JOIN "ProductGroup" pg
        ON pg.id = p."productGroupId"
      JOIN "ProductCategory" pc
        ON pc.id = pg."productCategoryId"
      JOIN "Sale" sale
        ON sale.id = si."saleId"
      -- WHERE si."invId" = 6
      WHERE sale."date" BETWEEN ${startDate} AND ${endDate}
        ${invIdFilter}
      GROUP BY
        si."productId",
        p."sku",
        pg."name",
        pc."name",
        pc."gender"
      ORDER BY
        "totalQuantity" DESC;
     `;

    return rows;
  }
}
