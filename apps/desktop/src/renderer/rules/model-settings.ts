import { sameModelServer } from "@magpiecut/core";
import type { ModelCheck, ModelKeyAction, ModelServer, ServerStatus } from "@magpiecut/core";

export function keyAction(
  saved: ServerStatus | null,
  draft: ModelServer,
  remove: boolean,
  value: string,
): ModelKeyAction {
  if (value) {
    return { _tag: "Set", value };
  }
  return !remove && saved?.hasKey && sameModelServer(saved.server, draft)
    ? { _tag: "Keep" }
    : { _tag: "Remove" };
}

export function modelAbility(check: ModelCheck) {
  if (check.pictures) {
    return check.tools ? "both" : "describe";
  }
  return check.tools ? "edit" : "neither";
}
