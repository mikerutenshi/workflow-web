import { PoStatus } from '@/generated/prisma/client';
import {
  checkPoStatusChange,
  closeReasonFor,
  PoStatusLine,
} from './po-status.util';

const PO = { poNo: 'ORD-261213-0001', status: PoStatus.OPEN };

const line = (
  produced: number,
  works: PoStatusLine['works'] = [],
): PoStatusLine => ({
  sku: 'A011905-Black',
  sizes: [
    { label: '40', quantity: 4, produced },
    { label: '41', quantity: 2, produced: 2 },
  ],
  works,
});

describe('checkPoStatusChange', () => {
  it('allows reopening and no-op changes', () => {
    const busy = [line(0, [{ orderNo: 'WRK-1', completed: false }])];
    expect(checkPoStatusChange(PO, busy, PoStatus.OPEN)).toBeNull();
    expect(
      checkPoStatusChange(
        { ...PO, status: PoStatus.CANCELED },
        busy,
        PoStatus.OPEN,
      ),
    ).toBeNull();
    expect(
      checkPoStatusChange(
        { ...PO, status: PoStatus.CLOSED },
        busy,
        PoStatus.CLOSED,
      ),
    ).toBeNull();
  });

  describe('cancel', () => {
    it('is allowed with no work orders', () => {
      expect(checkPoStatusChange(PO, [line(0)], PoStatus.CANCELED)).toBeNull();
    });

    it('is refused while work orders exist', () => {
      expect(
        checkPoStatusChange(
          PO,
          [line(0, [{ orderNo: 'WRK-1', completed: false }])],
          PoStatus.CANCELED,
        ),
      ).toBe('ORD-261213-0001 has work orders WRK-1; delete them first.');
    });

    it('points to closing short when shoes were made', () => {
      expect(
        checkPoStatusChange(
          { ...PO, status: PoStatus.CLOSED },
          [
            line(4, [
              { orderNo: 'WRK-1', completed: true },
              { orderNo: 'WRK-2', completed: false },
            ]),
          ],
          PoStatus.CANCELED,
        ),
      ).toBe(
        'ORD-261213-0001 has finished work orders (WRK-1); close it short instead.',
      );
    });
  });

  describe('close', () => {
    it('is allowed when every size is produced', () => {
      expect(
        checkPoStatusChange(
          PO,
          [line(4, [{ orderNo: 'WRK-1', completed: true }])],
          PoStatus.CLOSED,
        ),
      ).toBeNull();
    });

    it('is refused while a work order is unfinished, even with a reason', () => {
      expect(
        checkPoStatusChange(
          PO,
          [line(4, [{ orderNo: 'WRK-1', completed: false }])],
          PoStatus.CLOSED,
          'dropped',
        ),
      ).toBe("WRK-1 isn't finished; finish or delete it first.");
    });

    it('needs a reason to close short', () => {
      expect(checkPoStatusChange(PO, [line(2)], PoStatus.CLOSED, '  ')).toBe(
        "ORD-261213-0001 isn't fully produced (A011905-Black 40: 2 of 4); give a reason to close it short.",
      );
      expect(
        checkPoStatusChange(PO, [line(2)], PoStatus.CLOSED, 'Customer dropped'),
      ).toBeNull();
    });

    it('refuses a canceled order', () => {
      expect(
        checkPoStatusChange(
          { ...PO, status: PoStatus.CANCELED },
          [line(4)],
          PoStatus.CLOSED,
        ),
      ).toBe('ORD-261213-0001 is canceled; reopen it first.');
    });

    it('refuses an overlong reason', () => {
      expect(
        checkPoStatusChange(PO, [line(2)], PoStatus.CLOSED, 'x'.repeat(256)),
      ).toMatch(/at most 255/);
    });
  });
});

describe('closeReasonFor', () => {
  it('keeps the reason only on a short close', () => {
    expect(closeReasonFor([line(2)], PoStatus.CLOSED, ' dropped ')).toBe(
      'dropped',
    );
    expect(closeReasonFor([line(4)], PoStatus.CLOSED, 'dropped')).toBeNull();
    expect(closeReasonFor([line(2)], PoStatus.OPEN, 'dropped')).toBeNull();
  });
});
