import type { JobEvent } from "@magpiecut/core";
import type { JobStage, Messages } from "../i18n/types.ts";

/** A correction and new pictures report the same stage as planning, but the user asked for something else. */
export function jobLabel(kind: JobEvent["kind"], stage: JobStage, t: Messages): string {
  if (kind === "revise") {
    return t.history.revising;
  }
  return kind === "pictures" ? t.history.pictures : t.jobStages[stage];
}
