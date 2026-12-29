/**
 * Pure rules for range selection growth/shrinking, 2D grid navigation,
 * and mixed/indeterminate checkbox aggregation.
 */

export type CheckedState = boolean | "mixed";

export interface RangeSelectionState {
  readonly selected: ReadonlyArray<string>;
  readonly anchor: string | null;
  readonly baseSelected: ReadonlyArray<string>;
}

/**
 * Compute the inclusive ordered slice between anchorKey and targetKey.
 * Preserves the list's order regardless of whether target is before or after anchor.
 */
export function computeRangeSlice(
  order: ReadonlyArray<string>,
  anchorKey: string,
  targetKey: string,
): ReadonlyArray<string> {
  const anchorIndex = order.indexOf(anchorKey);
  const targetIndex = order.indexOf(targetKey);
  if (anchorIndex === -1 || targetIndex === -1) {
    return targetIndex === -1 ? [] : [targetKey];
  }
  const start = Math.min(anchorIndex, targetIndex);
  const end = Math.max(anchorIndex, targetIndex);
  return order.slice(start, end + 1);
}

/**
 * Grow, shrink, or reverse a Shift-range selection relative to its anchor,
 * preserving items that were already selected before the range started.
 */
export function extendRangeSelection(
  state: RangeSelectionState,
  order: ReadonlyArray<string>,
  targetKey: string,
  options?: { readonly additive?: boolean; readonly disabledKeys?: ReadonlySet<string> },
): RangeSelectionState {
  const additive = options?.additive ?? true;
  const disabled = options?.disabledKeys;
  const anchor = state.anchor ?? targetKey;
  const range = computeRangeSlice(order, anchor, targetKey).filter((key) => !disabled?.has(key));

  const nextSet = new Set<string>(additive ? state.baseSelected : []);
  for (const key of range) {
    nextSet.add(key);
  }

  return {
    selected: order.filter((key) => nextSet.has(key)),
    anchor,
    baseSelected: additive ? state.baseSelected : [],
  };
}

/**
 * Toggle a single item and reset the range anchor + base snapshot.
 */
export function toggleSelectionItem(
  state: RangeSelectionState,
  order: ReadonlyArray<string>,
  targetKey: string,
  disabledKeys?: ReadonlySet<string>,
): RangeSelectionState {
  if (disabledKeys?.has(targetKey)) {
    return state;
  }
  const set = new Set(state.selected);
  if (set.has(targetKey)) {
    set.delete(targetKey);
  } else {
    set.add(targetKey);
  }
  const nextSelected = order.filter((key) => set.has(key));
  return {
    selected: nextSelected,
    anchor: targetKey,
    baseSelected: nextSelected,
  };
}

/**
 * Choose a single item, replacing previous selection and setting anchor.
 */
export function chooseSelectionItem(
  targetKey: string,
  disabledKeys?: ReadonlySet<string>,
): RangeSelectionState {
  if (disabledKeys?.has(targetKey)) {
    return { selected: [], anchor: null, baseSelected: [] };
  }
  return {
    selected: [targetKey],
    anchor: targetKey,
    baseSelected: [targetKey],
  };
}

/**
 * Aggregate a collection of boolean item states into checked / unchecked / mixed.
 */
export function computeCheckedState(selectedCount: number, totalCount: number): CheckedState {
  if (totalCount <= 0 || selectedCount <= 0) {
    return false;
  }
  if (selectedCount >= totalCount) {
    return true;
  }
  return "mixed";
}

/**
 * Convert a 2D grid coordinate (row, col) to a flat item index, or null if out of bounds.
 */
export function gridCellToIndex(
  row: number,
  col: number,
  columns: number,
  totalItems: number,
): number | null {
  if (row < 0 || col < 0 || columns <= 0 || col >= columns) {
    return null;
  }
  const index = row * columns + col;
  return index < totalItems ? index : null;
}

/**
 * Convert a flat item index to its 2D grid coordinate.
 */
export function indexToGridCell(
  index: number,
  columns: number,
): { readonly row: number; readonly col: number } {
  const safeCols = Math.max(1, columns);
  const safeIndex = Math.max(0, index);
  return {
    row: Math.floor(safeIndex / safeCols),
    col: safeIndex % safeCols,
  };
}
