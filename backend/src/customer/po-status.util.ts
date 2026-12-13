import { PoStatus } from '@/generated/prisma/client';

export const CLOSE_REASON_MAX = 255;

export type PoStatusLine = {
  sku: string;
  sizes: { label: string; quantity: number; produced: number }[];
  works: { orderNo: string; completed: boolean }[];
};

const list = (items: string[], max = 5) =>
  items.length > max
    ? `${items.slice(0, max).join(', ')}, …`
    : items.join(', ');

/**
 * Whether a purchase order may move to `to`. Returns why not, or null.
 *
 * Work orders can't be canceled, only deleted, so every linked work order
 * counts. Canceling needs none left; closing needs all of them finished, and
 * every size produced unless a reason is given (closing short).
 */
export function checkPoStatusChange(
  po: { poNo: string; status: PoStatus },
  lines: PoStatusLine[],
  to: PoStatus,
  reason?: string | null,
): string | null {
  if (to === po.status || to === PoStatus.OPEN) return null;

  const works = lines.flatMap((l) => l.works);

  if (to === PoStatus.CANCELED) {
    const finished = works.filter((w) => w.completed).map((w) => w.orderNo);
    if (finished.length) {
      return `${po.poNo} has finished work orders (${list(finished)}); close it short instead.`;
    }
    if (works.length) {
      return `${po.poNo} has work orders ${list(works.map((w) => w.orderNo))}; delete them first.`;
    }
    return null;
  }

  // CLOSED
  if (po.status === PoStatus.CANCELED) {
    return `${po.poNo} is canceled; reopen it first.`;
  }
  const unfinished = works.filter((w) => !w.completed).map((w) => w.orderNo);
  if (unfinished.length) {
    return `${list(unfinished)} ${unfinished.length > 1 ? "aren't" : "isn't"} finished; finish or delete ${unfinished.length > 1 ? 'them' : 'it'} first.`;
  }
  const short = lines.flatMap((l) =>
    l.sizes
      .filter((s) => s.produced < s.quantity)
      .map((s) => `${l.sku} ${s.label}: ${s.produced} of ${s.quantity}`),
  );
  if (short.length && !reason?.trim()) {
    return `${po.poNo} isn't fully produced (${list(short)}); give a reason to close it short.`;
  }
  if (reason && reason.trim().length > CLOSE_REASON_MAX) {
    return `The reason can be at most ${CLOSE_REASON_MAX} characters.`;
  }
  return null;
}

/** The reason stored on the order: only for a short close. */
export function closeReasonFor(
  lines: PoStatusLine[],
  to: PoStatus,
  reason?: string | null,
): string | null {
  if (to !== PoStatus.CLOSED) return null;
  const isShort = lines.some((l) =>
    l.sizes.some((s) => s.produced < s.quantity),
  );
  return isShort ? reason?.trim() || null : null;
}
