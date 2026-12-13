import { InvType, Prisma } from '@/generated/prisma/client';
import { assertExpectedPrice, priceForInvProduct } from './price-formula.util';

const invProduct = (msrp: number | null, discounts: string[] = []) => ({
  discounts: discounts.map((d) => new Prisma.Decimal(d)),
  product: {
    sku: 'M35401-Black',
    productGroup: { msrp, skuNumeric: '35401', productCategoryId: 1 },
  },
});
const store = {
  type: InvType.STOREFRONT,
  priceFormula: { offset: null, multiplier: new Prisma.Decimal('0.80') },
};

describe('priceForInvProduct', () => {
  it('applies the store formula to the group MSRP', () => {
    // 0.80 × 500,000 = 400,000 → up to 10,000, minus 100.
    expect(priceForInvProduct(invProduct(500000), store)).toBe(399900);
  });

  it('is null without an MSRP', () => {
    expect(priceForInvProduct(invProduct(null), store)).toBeNull();
  });
});

describe('assertExpectedPrice', () => {
  it('passes when nothing was shown or it matches', () => {
    expect(() => assertExpectedPrice('X', undefined, 100)).not.toThrow();
    expect(() => assertExpectedPrice('X', 100, 100)).not.toThrow();
    expect(() => assertExpectedPrice('X', null, null)).not.toThrow();
  });

  it('refuses a changed price', () => {
    expect(() => assertExpectedPrice('M35401-Black', 399900, 449900)).toThrow(
      'The price of M35401-Black changed (Rp 399,900 → Rp 449,900); check and save again.',
    );
    expect(() => assertExpectedPrice('X', null, 100)).toThrow(/no price/);
  });
});
