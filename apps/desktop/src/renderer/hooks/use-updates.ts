import type { DesktopApi, DesktopError, UpdateFailure, UpdateState } from "@magpiecut/core";
import { useCallback, useEffect, useState } from "react";
import { canInstallReadyUpdate, shouldShowUpdateNotice } from "../rules/update-rules.ts";

const INITIAL_UPDATE_STATE: UpdateState = { _tag: "Idle", installedVersion: "" };

export interface UseUpdatesOptions {
  readonly api: DesktopApi;
  readonly busy: boolean;
  readonly onError: (error: DesktopError) => void;
}

export function useUpdates({ api, busy, onError }: UseUpdatesOptions) {
  const [state, setState] = useState<UpdateState>(INITIAL_UPDATE_STATE);
  const [dismissedVersion, setDismissedVersion] = useState<string | null>(null);
  const [dismissedFailure, setDismissedFailure] = useState<UpdateFailure | null>(null);

  useEffect(() => {
    let active = true;
    const stop = api.onUpdateState((next) => {
      if (!active) {
        return;
      }
      setState(next);
      if (next._tag !== "Failed") {
        setDismissedFailure(null);
      }
    });
    void api.getUpdateState().then((reply) => {
      if (active && reply._tag === "Ok") {
        setState(reply.value);
      }
    });
    return () => {
      active = false;
      stop();
    };
  }, [api]);

  const visible = shouldShowUpdateNotice(state, dismissedVersion, dismissedFailure);
  const canInstall = canInstallReadyUpdate(state, busy);

  const installNow = useCallback(async () => {
    if (!canInstall) {
      return;
    }
    const reply = await api.installUpdate();
    if (reply._tag === "Ok") {
      setState(reply.value);
    } else {
      onError(reply.error);
    }
  }, [api, canInstall, onError]);

  const retryCheck = useCallback(async () => {
    setDismissedFailure(null);
    const reply = await api.checkForUpdates();
    if (reply._tag === "Ok") {
      setState(reply.value);
    } else {
      onError(reply.error);
    }
  }, [api, onError]);

  const dismiss = useCallback(() => {
    if (state._tag === "Ready") {
      setDismissedVersion(state.version);
    } else if (state._tag === "Failed") {
      setDismissedFailure(state.reason);
    }
  }, [state]);

  return {
    state,
    visible,
    canInstall,
    installNow,
    retryCheck,
    dismiss,
  };
}
