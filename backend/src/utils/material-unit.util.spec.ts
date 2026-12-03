import { MaterialUnit } from '@/generated/prisma/client';
import { UNIT_IN_BASE, unitDimension } from './material-unit.util';

describe('unitDimension', () => {
  it('covers every MaterialUnit', () => {
    for (const unit of Object.values(MaterialUnit)) {
      expect(unitDimension(unit)).toBeDefined();
    }
  });

  it.each([
    [MaterialUnit.CM2, MaterialUnit.SQFT],
    [MaterialUnit.M2, MaterialUnit.CM2],
    [MaterialUnit.CM, MaterialUnit.YARD],
    [MaterialUnit.PIECE, MaterialUnit.PAIR],
    [MaterialUnit.G, MaterialUnit.KG],
    [MaterialUnit.ML, MaterialUnit.L],
  ])('puts %s and %s in one dimension', (a, b) => {
    expect(unitDimension(a)).toBe(unitDimension(b));
  });

  it.each([
    [MaterialUnit.SQFT, MaterialUnit.M],
    [MaterialUnit.M, MaterialUnit.PIECE],
    [MaterialUnit.PAIR, MaterialUnit.SET],
    [MaterialUnit.KG, MaterialUnit.L],
  ])('keeps %s and %s apart', (a, b) => {
    expect(unitDimension(a)).not.toBe(unitDimension(b));
  });

  // Packages of unknown size: none converts into another, or into a count.
  it('gives each package unit its own dimension', () => {
    const packages = [
      MaterialUnit.SET,
      MaterialUnit.ROLL,
      MaterialUnit.SHEET,
      MaterialUnit.BOX,
      MaterialUnit.CONE,
    ];
    const dimensions = packages.map(unitDimension);
    expect(new Set(dimensions).size).toBe(packages.length);
    expect(dimensions).not.toContain(unitDimension(MaterialUnit.PIECE));
  });
});

describe('UNIT_IN_BASE', () => {
  it('covers every MaterialUnit with a positive size', () => {
    for (const unit of Object.values(MaterialUnit)) {
      expect(UNIT_IN_BASE[unit]).toBeGreaterThan(0);
    }
  });

  it('converts within a dimension', () => {
    expect(UNIT_IN_BASE.M2 / UNIT_IN_BASE.CM2).toBe(10_000);
    expect(UNIT_IN_BASE.SQFT / UNIT_IN_BASE.CM2).toBeCloseTo(929.0304);
    expect(UNIT_IN_BASE.M / UNIT_IN_BASE.CM).toBe(100);
    expect(UNIT_IN_BASE.YARD / UNIT_IN_BASE.M).toBeCloseTo(0.9144);
    expect(UNIT_IN_BASE.PAIR / UNIT_IN_BASE.PIECE).toBe(2);
    expect(UNIT_IN_BASE.KG / UNIT_IN_BASE.G).toBe(1_000);
    expect(UNIT_IN_BASE.L / UNIT_IN_BASE.ML).toBe(1_000);
  });

  // The base of each dimension is the unit sized 1.
  it('sizes each dimension base at 1', () => {
    for (const unit of [
      MaterialUnit.CM2,
      MaterialUnit.CM,
      MaterialUnit.PIECE,
      MaterialUnit.G,
      MaterialUnit.ML,
    ]) {
      expect(UNIT_IN_BASE[unit]).toBe(1);
    }
  });
});
