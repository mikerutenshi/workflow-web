import {
  PoStatus,
  Prisma,
  PriceFormula,
  Progress,
} from '@/generated/prisma/client';
import { Operation } from '@/models/operation.enum';
import { PurchaseOrderLinePrice } from '@/models/purchase-order-line-price.model';
import { PurchaseOrderDetail } from '@/models/purchase-order.model';
import { User } from '@/models/user.model';
import { PrismaService } from '@/prisma/prisma.service';
import {
  computePrice,
  generateId,
  getStartOfDay,
} from '@/utils/functions.util';
import { assertExpectedPrice } from '@/utils/price-formula.util';
import { withUniqueRetry } from '@/utils/prisma-error.util';
import { Injectable } from '@nestjs/common';
import dayjs from 'dayjs';
import { PurchaseOrderCreateDto } from './dto/purchase-order-create.dto';
import { PurchaseOrderItemInputDto } from './dto/purchase-order-item-input.dto';
import { PurchaseOrderPricePreviewDto } from './dto/purchase-order-price-preview.dto';
import { PurchaseOrderUpdateDto } from './dto/purchase-order-update.dto';
import {
  checkPoStatusChange,
  closeReasonFor,
  PoStatusLine,
} from './po-status.util';

const PO_INCLUDE = {
  customer: true,
  items: {
    include: {
      product: true,
      itemSizes: { include: { size: true }, orderBy: { sizeId: 'asc' } },
      // Every linked work counts as planned (work orders are deleted, never
      // canceled); completed ones count as produced.
      works: {
        select: {
          orderNo: true,
          progress: true,
          workSizes: { select: { sizeId: true, quantity: true } },
        },
      },
    },
    orderBy: { id: 'asc' },
  },
} satisfies Prisma.PurchaseOrderInclude;

type PoRow = Prisma.PurchaseOrderGetPayload<{ include: typeof PO_INCLUDE }>;

function toPoDetail(row: PoRow): PurchaseOrderDetail {
  return {
    ...row,
    items: row.items.map(({ works, ...item }) => {
      const sum = (sizeId: number, onlyCompleted: boolean) =>
        works
          .filter((w) => !onlyCompleted || w.progress === Progress.COMPLETED)
          .flatMap((w) => w.workSizes)
          .filter((s) => s.sizeId === sizeId)
          .reduce((total, s) => total + s.quantity, 0);
      return {
        ...item,
        discounts: item.discounts.map((d) => d.toFixed(4)),
        itemSizes: item.itemSizes.map((s) => {
          const produced = sum(s.sizeId, true);
          return {
            ...s,
            planned: sum(s.sizeId, false),
            produced,
            remaining: Math.max(0, s.quantity - produced),
          };
        }),
      };
    }),
  };
}

function assertUniqueProducts(items: PurchaseOrderItemInputDto[]): void {
  const seen = new Set<number>();
  for (const item of items) {
    if (seen.has(item.productId)) {
      throw new Error(`Product ${item.productId} is on the order twice.`);
    }
    seen.add(item.productId);
    const sizes = new Set(item.itemSizes.map((s) => s.sizeId));
    if (sizes.size !== item.itemSizes.length) {
      throw new Error(`Product ${item.productId} lists a size twice.`);
    }
  }
}

@Injectable()
export class PurchaseOrderService {
  constructor(private prisma: PrismaService) {}

  // The customer's formula applied to each line's group MSRP. A line already
  // on the order keeps its price (and, unless given, its discounts).
  private async priceLines(
    tx: Prisma.TransactionClient,
    formula: PriceFormula | null,
    items: Pick<
      PurchaseOrderItemInputDto,
      'productId' | 'discounts' | 'expectedPrice'
    >[],
    kept: Map<number, { price: number | null; discounts: Prisma.Decimal[] }>,
  ) {
    const products = await tx.product.findMany({
      where: { id: { in: items.map((i) => i.productId) } },
      select: {
        id: true,
        sku: true,
        productGroup: {
          select: { msrp: true, skuNumeric: true, productCategoryId: true },
        },
      },
    });
    return items.map((item) => {
      const product = products.find((p) => p.id === item.productId);
      if (!product) throw new Error(`Product ${item.productId} not found.`);
      const current = kept.get(item.productId);
      const discounts = item.discounts
        ? item.discounts.map((d) => new Prisma.Decimal(d))
        : (current?.discounts ?? formula?.profitMargins ?? []);
      const price = current
        ? current.price
        : computePrice(
            product.productGroup.msrp,
            product.productGroup.skuNumeric,
            product.sku,
            product.productGroup.productCategoryId,
            null,
            discounts,
            formula?.offset,
            formula?.multiplier,
          );
      if (!current) assertExpectedPrice(product.sku, item.expectedPrice, price);
      return { productId: item.productId, price, discounts };
    });
  }

  // What new lines would be priced at for this customer, by the same code
  // that prices them on save. The form shows it before saving.
  async previewPurchaseOrderPrices({
    customerId,
    lines,
  }: PurchaseOrderPricePreviewDto): Promise<PurchaseOrderLinePrice[]> {
    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
      include: { priceFormula: true },
    });
    if (!customer) throw new Error(`Customer with ID ${customerId} not found.`);
    const priced = await this.priceLines(
      this.prisma,
      customer.priceFormula,
      lines,
      new Map(),
    );
    return priced.map((line) => ({
      productId: line.productId,
      price: line.price,
      discounts: line.discounts.map((d) => d.toFixed(4)),
    }));
  }

  // A preview for the form; createPurchaseOrder assigns the real one.
  generatePoNo(date: Date): Promise<string> {
    return this.nextPoNo(this.prisma, date);
  }

  // ORD-<yymmdd>-<seq>, numbered per order date like work orders.
  private async nextPoNo(
    tx: Prisma.TransactionClient,
    date: Date,
  ): Promise<string> {
    const startOfDay = getStartOfDay(date);
    const last = await tx.purchaseOrder.findFirst({
      where: {
        poNo: { startsWith: `${Operation.Order}-` },
        date: { gte: startOfDay, lt: dayjs(startOfDay).add(1, 'day').toDate() },
      },
      orderBy: { poNo: 'desc' },
      select: { poNo: true },
    });
    return generateId(Operation.Order, last?.poNo, date);
  }

  private async getCustomerForOrder(
    tx: Prisma.TransactionClient,
    customerId: number,
  ) {
    const customer = await tx.customer.findUnique({
      where: { id: customerId },
      include: { priceFormula: true },
    });
    if (!customer) throw new Error(`Customer with ID ${customerId} not found.`);
    if (customer.archived) {
      throw new Error(`${customer.name} is archived; unarchive it first.`);
    }
    return customer;
  }

  createPurchaseOrder(
    data: PurchaseOrderCreateDto,
    user: User,
  ): Promise<PurchaseOrderDetail> {
    assertUniqueProducts(data.items);
    const { items, ...fields } = data;

    // A clash on poNo (two saves in the same instant) reruns the save.
    return withUniqueRetry(() =>
      this.prisma.$transaction(async (tx) => {
        const customer = await this.getCustomerForOrder(tx, data.customerId);
        const priced = await this.priceLines(
          tx,
          customer.priceFormula,
          items,
          new Map(),
        );
        const created = await tx.purchaseOrder.create({
          data: {
            ...fields,
            poNo: await this.nextPoNo(tx, data.date),
            createdBy: user.id,
            items: {
              create: items.map((item, i) => ({
                productId: item.productId,
                price: priced[i].price,
                discounts: priced[i].discounts,
                itemSizes: { create: item.itemSizes },
              })),
            },
          },
          include: PO_INCLUDE,
        });
        return toPoDetail(created);
      }),
    );
  }

  // Only an open order changes. Lines are matched by product: a kept line is
  // updated in place, so it keeps its price and its work orders; a removed
  // line must have no work orders. Changing the customer reprices every line.
  updatePurchaseOrder(
    id: number,
    data: PurchaseOrderUpdateDto,
    user: User,
  ): Promise<PurchaseOrderDetail> {
    const { items, ...fields } = data;
    if (items) assertUniqueProducts(items);

    return this.prisma.$transaction(async (tx) => {
      const order = await tx.purchaseOrder.findUniqueOrThrow({
        where: { id },
        include: {
          items: {
            include: {
              product: { select: { sku: true } },
              _count: { select: { works: true } },
            },
          },
        },
      });
      if (order.status !== PoStatus.OPEN) {
        throw new Error(
          `${order.poNo} is ${order.status.toLowerCase()}; reopen it to make changes.`,
        );
      }
      const customerChanged =
        fields.customerId !== undefined &&
        fields.customerId !== order.customerId;
      const customer = await this.getCustomerForOrder(
        tx,
        fields.customerId ?? order.customerId,
      );

      await tx.purchaseOrder.update({
        where: { id },
        data: { ...fields, updatedBy: user.id },
      });

      // Without items, a customer change still reprices the current lines.
      const lines: PurchaseOrderItemInputDto[] =
        items ??
        (customerChanged
          ? order.items.map((i) => ({
              productId: i.productId,
              itemSizes: [],
            }))
          : []);
      if (lines.length) {
        const kept = new Map(
          customerChanged
            ? []
            : order.items.map((i) => [
                i.productId,
                { price: i.price, discounts: i.discounts },
              ]),
        );
        const priced = await this.priceLines(
          tx,
          customer.priceFormula,
          lines,
          kept,
        );

        if (items) {
          const wanted = new Set(items.map((i) => i.productId));
          for (const old of order.items) {
            if (wanted.has(old.productId)) continue;
            if (old._count.works > 0) {
              throw new Error(
                `${old.product.sku} has work orders, so it can't be removed from ${order.poNo}.`,
              );
            }
            await tx.purchaseOrderItem.delete({ where: { id: old.id } });
          }
        }

        for (const [i, line] of lines.entries()) {
          const old = order.items.find((o) => o.productId === line.productId);
          const values = {
            price: priced[i].price,
            discounts: priced[i].discounts,
          };
          const sizes = items
            ? {
                itemSizes: { deleteMany: {}, create: line.itemSizes },
              }
            : {};
          if (old) {
            await tx.purchaseOrderItem.update({
              where: { id: old.id },
              data: { ...values, ...sizes },
            });
          } else {
            await tx.purchaseOrderItem.create({
              data: {
                purchaseOrderId: id,
                productId: line.productId,
                ...values,
                itemSizes: { create: line.itemSizes },
              },
            });
          }
        }
      }

      return toPoDetail(
        await tx.purchaseOrder.findUniqueOrThrow({
          where: { id },
          include: PO_INCLUDE,
        }),
      );
    });
  }

  async setPurchaseOrderStatus(
    id: number,
    status: PoStatus,
    user: User,
    reason?: string | null,
  ): Promise<PurchaseOrderDetail> {
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.purchaseOrder.findUniqueOrThrow({
        where: { id },
        include: PO_INCLUDE,
      });
      if (row.status === status) return toPoDetail(row);
      const detail = toPoDetail(row);
      const lines: PoStatusLine[] = detail.items.map((item, i) => ({
        sku: item.product.sku,
        sizes: item.itemSizes.map((s) => ({
          label: s.size.eu,
          quantity: s.quantity,
          produced: s.produced,
        })),
        works: row.items[i].works.map((w) => ({
          orderNo: w.orderNo,
          completed: w.progress === Progress.COMPLETED,
        })),
      }));
      const refusal = checkPoStatusChange(row, lines, status, reason);
      if (refusal) throw new Error(refusal);
      return toPoDetail(
        await tx.purchaseOrder.update({
          where: { id },
          data: {
            status,
            closeReason: closeReasonFor(lines, status, reason),
            updatedBy: user.id,
          },
          include: PO_INCLUDE,
        }),
      );
    });
  }

  async getPurchaseOrders(filter: {
    customerId?: number | null;
    status?: PoStatus | null;
    startDate?: Date | null;
    endDate?: Date | null;
  }): Promise<PurchaseOrderDetail[]> {
    const rows = await this.prisma.purchaseOrder.findMany({
      where: {
        ...(filter.customerId != null && { customerId: filter.customerId }),
        ...(filter.status != null && { status: filter.status }),
        ...((filter.startDate || filter.endDate) && {
          date: {
            ...(filter.startDate && { gte: filter.startDate }),
            ...(filter.endDate && { lte: filter.endDate }),
          },
        }),
      },
      include: PO_INCLUDE,
      orderBy: [{ date: 'desc' }, { poNo: 'desc' }],
    });
    return rows.map(toPoDetail);
  }

  async getPurchaseOrder(id: number): Promise<PurchaseOrderDetail> {
    const row = await this.prisma.purchaseOrder.findUnique({
      where: { id },
      include: PO_INCLUDE,
    });
    if (!row) throw new Error(`Purchase order with ID ${id} not found.`);
    return toPoDetail(row);
  }

  // Refused while any line has work orders: deleting would silently cut
  // production loose from the order. Delete the work orders first, or close
  // the order (short) if some were finished.
  deletePurchaseOrder(id: number): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const works = await tx.work.count({
        where: { purchaseOrderItem: { purchaseOrderId: id } },
      });
      if (works > 0) {
        throw new Error(
          `This order has ${works} work order(s); delete them first, or close the order.`,
        );
      }
      await tx.purchaseOrder.delete({ where: { id } });
      return true;
    });
  }
}
