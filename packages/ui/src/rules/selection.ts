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
