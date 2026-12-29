import type {
  DesktopApi,
  DesktopError,
  DescribingState,
  LibraryCounts,
  LibrarySource,
} from "@magpiecut/core";
import { useCallback, useEffect, useRef, useState } from "react";

export const libraryTotal = (counts: LibraryCounts) =>
  counts.done + counts.waiting + counts.failed + counts.cloud;

interface Snapshot {
  state: DescribingState;
  sources: ReadonlyArray<LibrarySource>;
  revision: number;
}

/** The summary shared by Library and Film. Only Library requests the visible rows. */
export function useLibrary(api: DesktopApi, onError: (error: DesktopError) => void) {
  const [data, setData] = useState<Snapshot | null>(null);
  const [error, setError] = useState<DesktopError | null>(null);
  const sequence = useRef(0);
  const refresh = useCallback(async () => {
    const revision = ++sequence.current;
    const [state, sources] = await Promise.all([api.describingState(), api.listSources()]);
    if (sequence.current !== revision) {
      return;
    }
    if (state._tag === "Ok" && sources._tag === "Ok") {
      setData({ state: state.value, sources: sources.value, revision });
      setError(null);
    } else {
      const failure = [state, sources].find((reply) => reply._tag === "Error");
      if (failure) {
        setError(failure.error);
        onError(failure.error);
      }
    }
  }, [api, onError]);
  useEffect(() => {
    const stop = api.onLibraryChanged(() => void refresh());
    void refresh();
    return stop;
  }, [api, refresh]);
  const state = data?.state ?? null;
  return {
    state,
    counts: state,
    sources: data?.sources ?? [],
    total: state ? libraryTotal(state) : 0,
    revision: data?.revision ?? 0,
    error,
    refresh,
  };
}
