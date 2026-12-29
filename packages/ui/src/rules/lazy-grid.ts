/** Rows drawn above and below the visible ones. */
const SPARE_ROWS = 2;

/**
 * The positions of the items worth drawing, in order: those in the visible rows and near them, and
 * the focused one with its neighbours, so that Tab goes on from it after scrolling away.
 */
export function itemsToDraw(
  count: number,
  columns: number,
  firstRow: number,
  lastRow: number,
  focused: number,
): ReadonlyArray<number> {
  const finalRow = Math.max(0, Math.ceil(count / columns) - 1);
  const from = Math.max(0, Math.min(finalRow, firstRow) - SPARE_ROWS) * columns;
  const to = Math.min(count, (Math.max(0, lastRow) + SPARE_ROWS + 1) * columns);
  const inView = Array.from({ length: Math.max(0, to - from) }, (_, index) => from + index);
  const inUse =
    focused < 0 ? [] : [focused - 1, focused, focused + 1].filter((n) => n >= 0 && n < count);
  return [...inUse.filter((n) => n < from), ...inView, ...inUse.filter((n) => n >= to)];
}
