/**
 * Pure rules used by Checkbox and MediaGrid for mixed-state aggregation
 * and 2D grid coordinate mapping.
 */

export type CheckedState = boolean | "mixed";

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
