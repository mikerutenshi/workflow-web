import { DosLine, DosProduct } from './dos-bom.types';
import { collapseSingleLines } from './dos-collapse';

const REPEATABLE = new Set(['Lapis']);

function product(oldCode: string, model: string, lines: DosLine[]): DosProduct {
  return { oldCode, name: `${model} ${oldCode}`, model, key: oldCode, lines };
}

describe('collapseSingleLines', () => {
  it('leaves a product with one line per part alone', () => {
    const p = product('A', 'M1', [
      ['Sol', 'TPR Black', 1],
      ['Lapis', 'Kain', 2],
    ]);
    const result = collapseSingleLines([p], REPEATABLE);
    expect(result).toEqual({ merged: 0, drops: [] });
    expect(p.lines).toHaveLength(2);
  });

  it('keeps every line of a repeatable part', () => {
    const p = product('A', 'M1', [
      ['Lapis', 'Kain', 2],
      ['Lapis', 'Busa', 1],
    ]);
    expect(collapseSingleLines([p], REPEATABLE).merged).toBe(0);
    expect(p.lines).toHaveLength(2);
  });

  it('merges identical lines of a single part without reporting', () => {
    const p = product('A', 'M1', [
      ['Sol', 'TPR Black', 1],
      ['Sol', 'TPR Black', 1],
    ]);
    expect(collapseSingleLines([p], REPEATABLE)).toEqual({
      merged: 1,
      drops: [],
    });
    expect(p.lines).toEqual([['Sol', 'TPR Black', 1]]);
  });

  it("keeps the material the model's other colorways use most", () => {
    const products = [
      product('A', 'M1', [
        ['Sol', 'TPR White', 1],
        ['Sol', 'TPR Black', 1],
      ]),
      product('B', 'M1', [['Sol', 'TPR Black', 1]]),
      product('C', 'M1', [['Sol', 'TPR Black', 1]]),
      // Another model's usage doesn't count.
      product('D', 'M2', [['Sol', 'TPR White', 1]]),
      product('E', 'M2', [['Sol', 'TPR White', 1]]),
    ];
    const { merged, drops } = collapseSingleLines(products, REPEATABLE);
    expect(merged).toBe(1);
    expect(products[0].lines).toEqual([['Sol', 'TPR Black', 1]]);
    expect(drops).toEqual([
      {
        oldCode: 'A',
        name: 'M1 A',
        part: 'Sol',
        kept: 'TPR Black',
        dropped: ['TPR White'],
      },
    ]);
  });

  it('keeps the first line on a tie', () => {
    const p = product('A', 'M1', [
      ['Sol', 'TPR White', 1],
      ['Sol', 'TPR Black', 1],
    ]);
    collapseSingleLines([p], REPEATABLE);
    expect(p.lines).toEqual([['Sol', 'TPR White', 1]]);
  });

  // A product listing one material twice counts once toward the model's usage.
  it('counts each product once per material', () => {
    const products = [
      product('A', 'M1', [
        ['Sol', 'TPR White', 1],
        ['Sol', 'TPR White', 1],
        ['Sol', 'TPR White', 1],
        ['Sol', 'TPR Black', 1],
      ]),
      product('B', 'M1', [['Sol', 'TPR Black', 1]]),
    ];
    collapseSingleLines(products, REPEATABLE);
    expect(products[0].lines).toEqual([['Sol', 'TPR Black', 1]]);
  });

  it('collapses each single part on its own and keeps the others', () => {
    const p = product('A', 'M1', [
      ['Sol', 'TPR Black', 1],
      ['Lapis', 'Kain', 2],
      ['Sol', 'TPR Black', 1],
      ['Last', 'Last 40', 1],
      ['Lapis', 'Busa', 1],
      ['Last', 'Last 40', 1],
    ]);
    expect(collapseSingleLines([p], REPEATABLE).merged).toBe(2);
    expect(p.lines).toEqual([
      ['Sol', 'TPR Black', 1],
      ['Lapis', 'Kain', 2],
      ['Lapis', 'Busa', 1],
      ['Last', 'Last 40', 1],
    ]);
  });
});
