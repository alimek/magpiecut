import type { AlbumId, AssetId, Project } from "@magpiecut/core";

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

/**
 * Removes an asset from a film's footage list without changing any existing cut version.
 * Reports which existing cut versions still reference the asset so the UI can reassure the user.
 */
export function removeAssetFromFilm(
  project: Pick<Project, "assetIds" | "cuts">,
  assetId: AssetId,
): {
  readonly nextAssetIds: ReadonlyArray<AssetId>;
  readonly usedInVersions: ReadonlyArray<number>;
} {
  const nextAssetIds = project.assetIds.filter((id) => id !== assetId);
  const usedInVersions = project.cuts
    .filter((cut) => cut.video.some((clip) => clip.assetId === assetId))
    .map((cut) => cut.version);
  return { nextAssetIds, usedInVersions };
}

/**
 * Chosen albums are shown one under another in album order. Clicking an album that is not yet in
 * the film shows it at the top so the user sees its items immediately while keeping chosen albums.
 */
export function pickerVisibleAlbumIds(
  allAlbumIds: ReadonlyArray<AlbumId>,
  inFilmAlbumIds: ReadonlyArray<AlbumId>,
  browsedAlbumId: AlbumId | null,
): ReadonlyArray<AlbumId> {
  const known = new Set(allAlbumIds);
  const inFilm = new Set(inFilmAlbumIds.filter((id) => known.has(id)));
  const orderedChosen = allAlbumIds.filter((id) => inFilm.has(id));
  if (browsedAlbumId && known.has(browsedAlbumId) && !inFilm.has(browsedAlbumId)) {
    return [browsedAlbumId, ...orderedChosen];
  }
  return orderedChosen;
}

/** Delete/Backspace removes footage only when focus is not in an editable field or a dialog. */
export function shouldHandleDeleteShortcut(
  targetTagName: string,
  isContentEditable: boolean,
  insideDialog: boolean,
): boolean {
  if (insideDialog || isContentEditable) {
    return false;
  }
  const tag = targetTagName.toUpperCase();
  return tag !== "INPUT" && tag !== "TEXTAREA" && tag !== "SELECT";
}
