import type { DesktopApi, DesktopError, ExportFolder, ProjectId } from "@magpiecut/core";
import { useEffect, useRef, useState } from "react";

export interface UseExportFolderOptions {
  readonly api: DesktopApi;
  /** Null while the export dialog is closed. */
  readonly projectId: ProjectId | null;
  readonly onError: (code: DesktopError) => void;
}

export function useExportFolder({ api, projectId, onError }: UseExportFolderOptions) {
  const [shown, setShown] = useState<{ of: ProjectId; folder: ExportFolder } | null>(null);
  // A new choice is never replaced by an answer to an older question.
  const lastRef = useRef(0);

  useEffect(() => {
    if (!projectId) {
      return;
    }
    const check = () => {
      const asked = ++lastRef.current;
      void api.getExportFolder(projectId).then((reply) => {
        if (asked !== lastRef.current) {
          return;
        }
        if (reply._tag === "Ok") {
          setShown({ of: projectId, folder: reply.value });
        } else {
          onError(reply.error);
        }
      });
    };
    check();
    // The user may have connected the disk or given access in the meantime.
    window.addEventListener("focus", check);
    return () => window.removeEventListener("focus", check);
  }, [api, projectId, onError]);

  return {
    folder: shown && shown.of === projectId ? shown.folder : null,
    choose: async () => {
      if (!projectId) {
        return;
      }
      const reply = await api.chooseExportFolder(projectId);
      lastRef.current += 1;
      if (reply._tag === "Ok") {
        setShown({ of: projectId, folder: reply.value });
      } else {
        onError(reply.error);
      }
    },
  };
}
