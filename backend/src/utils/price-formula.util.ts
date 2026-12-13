import {
  InvType,
  Prisma,
  PriceFormula as PriceFormulaRow,
} from '@/generated/prisma/client';
import { PriceFormula } from '@/models/price-formula.model';
import { computePrice } from './functions.util';

// Decimals go out as fixed strings, like InventoryService does.
export function toPriceFormulaModel(
  formula: PriceFormulaRow | null,
): PriceFormula | null {
  if (!formula) return null;
  return {
    id: formula.id,
    multiplier: formula.multiplier?.toFixed(2) ?? null,
    offset: formula.offset,
    profitMargins: formula.profitMargins.map((m) => m.toFixed(4)),
  };
}

type PricedInvProduct = {
  discounts: Prisma.Decimal[];
  product: {
    sku: string;
    productGroup: {
      msrp: number | null;
      skuNumeric: string;
      productCategoryId: number;
    };
  };
};
type PricedInventory = {
  type: InvType;
  priceFormula: Pick<PriceFormulaRow, 'offset' | 'multiplier'> | null;
};

/**
 * A store's price for one shoe, before its discounts: the group MSRP through
 * the store's formula. What the sale form shows and what a sale line freezes.
 */
export function priceForInvProduct(
  invProduct: PricedInvProduct,
  inventory: PricedInventory,
): number | null {
  const group = invProduct.product.productGroup;
  return computePrice(
    group.msrp,
    group.skuNumeric,
    invProduct.product.sku,
    group.productCategoryId,
    inventory.type,
    invProduct.discounts,
    inventory.priceFormula?.offset,
    inventory.priceFormula?.multiplier,
  );
}

const rupiah = (n: number | null) =>
  n == null ? 'no price' : `Rp ${n.toLocaleString('en-US')}`;

/**
 * The server prices every line on save. A form that showed a price sends it
 * back; if it no longer matches (MSRP, formula or discounts changed while the
 * form was open), refuse rather than save a price nobody saw.
 */
export function assertExpectedPrice(
  sku: string,
  expected: number | null | undefined,
  actual: number | null,
): void {
  if (expected === undefined) return;
  if ((expected ?? null) === actual) return;
  throw new Error(
    `The price of ${sku} changed (${rupiah(expected)} → ${rupiah(actual)}); check and save again.`,
  );
}
