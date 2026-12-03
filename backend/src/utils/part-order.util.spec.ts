import { partOrderChanges } from './part-order.util';

// Parts 1..n in order, ids 10, 20, 30...
const parts = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ id: (i + 1) * 10, order: i + 1 }));

// Applies the changes and returns ids in their new order.
function apply(
  list: { id: number; order: number }[],
  changes: { id: number; order: number }[],
): number[] {
  const order = new Map(list.map((p) => [p.id, p.order]));
  for (const c of changes) order.set(c.id, c.order);
  return [...order].sort((a, b) => a[1] - b[1]).map(([id]) => id);
}

describe('partOrderChanges', () => {
  it('changes nothing when the list is already 1..n', () => {
    expect(partOrderChanges(parts(4), null)).toEqual([]);
    expect(partOrderChanges(parts(4), 20, null)).toEqual([]);
  });

  it('moves a part up and shifts the ones in between down', () => {
    const list = parts(5);
    const changes = partOrderChanges(list, 40, 2);
    expect(apply(list, changes)).toEqual([10, 40, 20, 30, 50]);
    // 10 and 50 keep their place, so they aren't written.
    expect(changes.map((c) => c.id).sort()).toEqual([20, 30, 40]);
  });

  it('moves a part down', () => {
    const list = parts(4);
    expect(apply(list, partOrderChanges(list, 10, 3))).toEqual([
      20, 30, 10, 40,
    ]);
  });

  it('clamps a position past the end or below 1', () => {
    const list = parts(3);
    expect(apply(list, partOrderChanges(list, 10, 99))).toEqual([20, 30, 10]);
    expect(apply(list, partOrderChanges(list, 30, 0))).toEqual([30, 10, 20]);
  });

  // createPart inserts the new part with a huge order, so it sorts last.
  it('places a new part at the requested position', () => {
    const list = [...parts(3), { id: 99, order: 2147483647 }];
    expect(apply(list, partOrderChanges(list, 99, 1))).toEqual([
      99, 10, 20, 30,
    ]);
  });

  it('puts a new part without a position at the end, numbered n', () => {
    const list = [...parts(3), { id: 99, order: 2147483647 }];
    expect(partOrderChanges(list, 99, null)).toEqual([{ id: 99, order: 4 }]);
  });

  // After a delete the remaining parts close the gap.
  it('renumbers 1..n without gaps', () => {
    const list = [
      { id: 10, order: 1 },
      { id: 30, order: 3 },
      { id: 40, order: 4 },
    ];
    expect(partOrderChanges(list, null)).toEqual([
      { id: 30, order: 2 },
      { id: 40, order: 3 },
    ]);
  });

  it('does not touch the input list', () => {
    const list = parts(3);
    const copy = structuredClone(list);
    partOrderChanges(list, 30, 1);
    expect(list).toEqual(copy);
  });
});
