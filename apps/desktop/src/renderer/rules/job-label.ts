import type { JobEvent } from "@magpiecut/core";
import type { JobStage, Messages } from "../i18n/types.ts";

export function jobLabel(kind: JobEvent["kind"], stage: JobStage, t: Messages): string {
  return kind === "pictures" ? t.history.pictures : t.jobStages[stage];
}
