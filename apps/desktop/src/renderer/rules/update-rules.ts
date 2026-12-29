import type { UpdateFailure, UpdateState } from "@magpiecut/core";

/**
 * Decides whether the sidebar update card should be shown for the current update state.
 * "Later" hides a ready update only for that version (until the next app start or a newer version).
 * A check in the background that fails for a passing reason stays quiet: the next one tries again.
 */
export function shouldShowUpdateNotice(
  state: UpdateState,
  dismissedVersion: string | null,
  dismissedFailure: UpdateFailure | null,
  retried = false,
): boolean {
  switch (state._tag) {
    case "Idle":
    case "Deferred":
    case "Checking":
    case "Current":
      return false;
    case "Downloading":
    case "Installing":
      return true;
    case "Ready":
      return dismissedVersion !== state.version;
    case "Failed":
      return (
        dismissedFailure !== state.reason &&
        (retried || state.reason === "ReadOnly" || state.reason === "DamagedDownload")
      );
  }
}

/**
 * An update can only restart and install when it is Ready and no AI job or export is running.
 */
export function canInstallReadyUpdate(state: UpdateState, busy: boolean): boolean {
  return state._tag === "Ready" && !busy;
}
