import type { AssetId } from "@magpiecut/core";

/**
 * Inspector always follows the active search/filter: keep the current selection only if it matches,
 * otherwise pick the first matching item, or null when nothing matches.
 */
export function resolveInspectorSelection(
  filteredIds: ReadonlyArray<AssetId>,
  selectedId: AssetId | null,
): AssetId | null {
  if (selectedId && filteredIds.includes(selectedId)) {
    return selectedId;
  }
  return filteredIds[0] ?? null;
}

/**
 * Picks the next visible clip to select after removing one, keeping keyboard navigation predictable.
 */
export function nextSelectionAfterRemove(
  visibleIds: ReadonlyArray<AssetId>,
  removedId: AssetId,
): AssetId | null {
  const index = visibleIds.indexOf(removedId);
  if (index < 0) {
    return visibleIds[0] ?? null;
  }
  const remaining = visibleIds.filter((id) => id !== removedId);
  if (remaining.length === 0) {
    return null;
  }
  return remaining[Math.min(index, remaining.length - 1)] ?? null;
}

/**
 * "Use 0 selected" must stay enabled when the film previously had Photos footage so the user can
 * clear and save an empty selection.
 */
export function canConfirmPickerSelection(selectedCount: number, initialCount: number): boolean {
  return selectedCount > 0 || initialCount > 0;
}
