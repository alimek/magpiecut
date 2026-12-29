import type { AssetId, FootageItem } from "@magpiecut/core";

export interface RemovedFootageEntry {
  readonly index: number;
  readonly item: FootageItem;
}

/**
 * Restores one or more previously removed items near their original positions without
 * duplicating items that were added back in the meantime.
 */
export function restoreRemovedAssets(
  current: ReadonlyArray<FootageItem>,
  removed: ReadonlyArray<RemovedFootageEntry>,
): ReadonlyArray<FootageItem> {
  if (removed.length === 0) {
    return current;
  }
  const existingIds = new Set(current.map((item) => item.id));
  const toInsert = [...removed]
    .filter((entry) => !existingIds.has(entry.item.id))
    .sort((a, b) => a.index - b.index);
  if (toInsert.length === 0) {
    return current;
  }
  const next = [...current];
  for (const entry of toInsert) {
    if (existingIds.has(entry.item.id)) {
      continue;
    }
    existingIds.add(entry.item.id);
    const targetIndex = Math.max(0, Math.min(entry.index, next.length));
    next.splice(targetIndex, 0, entry.item);
  }
  return next;
}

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
