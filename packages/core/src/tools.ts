import { Schema as S } from "effect";
import { UseTerms, VoiceCost, Voice } from "./voice.ts";

/** Keep the three original assignments narrow for the film and consent screens. */
export const CliTool = S.Literals(["codex", "claude", "antigravity"]);
export type CliTool = typeof CliTool.Type;
export const Tool = S.Literals([...CliTool.literals, "own"]);
export type Tool = typeof Tool.Type;
export const ToolId = S.Literals([
  ...Tool.literals,
  "macos",
  "piper",
  "minimax",
  "elevenlabs",
  "openai",
  "runway",
]);
export type ToolId = typeof ToolId.Type;
export const ToolRole = S.Literals([
  "describe",
  "plan",
  "pictures",
  "speech",
  "music",
  "effects",
  "video",
]);
export type ToolRole = typeof ToolRole.Type;

/** Null turns a job off. Automatic is the default when there is no saved choice. */
export const ToolChoice = S.NullOr(S.Union([ToolId, S.Literal("automatic")]));
export type ToolChoice = typeof ToolChoice.Type;
export const ToolBlock = S.Literals([
  "missing",
  "incompatible",
  "signedOut",
  "limitReached",
  "checkAccount",
  "unverified",
  "noVoices",
  "failed",
]);
export type ToolBlock = typeof ToolBlock.Type;

export const Thinking = S.Literals(["low", "medium", "high", "xhigh", "max"]);
export type Thinking = typeof Thinking.Type;
const ToolModel = S.Struct({ id: S.String, name: S.String, thinking: S.Array(Thinking) });
export type ToolModel = typeof ToolModel.Type;

const Option = S.Struct({
  id: ToolId,
  name: S.String,
  models: S.optionalKey(S.Array(ToolModel)),
  version: S.NullOr(S.String),
  command: S.String,
  installUrl: S.String,
  verified: S.Boolean,
  testedVersion: S.optionalKey(S.String),
  account: S.Literals(["signedIn", "signedOut", "unknown", "local"]),
  cost: VoiceCost,
  /** A key may draw on an allowance first. Until proven for this account, treat it as metered. */
  mayIncludeQuota: S.Boolean,
  copies: S.Literals(["local", "images", "conversationsAndImages", "noSession", "provider"]),
  /** Missing when the provider or licence hasn't been verified. */
  use: S.optionalKey(UseTerms),
  blocked: S.NullOr(ToolBlock),
  reference: S.optionalKey(S.Boolean),
  transparency: S.optionalKey(S.Boolean),
  languages: S.optionalKey(S.Array(S.String)),
  voices: S.optionalKey(S.Array(Voice)),
});
export type ToolOption = typeof Option.Type;
const Job = S.Struct({
  role: ToolRole,
  preference: ToolChoice,
  selected: S.NullOr(ToolId),
  options: S.Array(Option),
  /** What went wrong last time, until the job works again or the user chooses a tool. */
  lastFailure: S.NullOr(S.Struct({ tool: ToolId, reason: ToolBlock })),
});
const Assignment = S.NullOr(
  S.Struct({ tool: Tool, model: S.String, thinking: S.optionalKey(Thinking) }),
);
export const Tools = S.Struct({
  installed: S.Array(
    S.Struct({
      id: Tool,
      canAnswerAsJson: S.Boolean,
      canLookAtPictures: S.Boolean,
      canMakePictures: S.Boolean,
    }),
  ),
  describe: Assignment,
  plan: Assignment,
  pictures: S.NullOr(Tool),
  jobs: S.Array(Job),
});
/** The renderer starts with empty assignments. IPC replies always include the full job list. */
export type Tools = Omit<typeof Tools.Type, "jobs"> & {
  readonly jobs?: (typeof Tools.Type)["jobs"];
};

/** Options arrive in preference order. A missing explicit choice must never cause a transfer. */
export function selectTool(options: ReadonlyArray<ToolOption>, preference: ToolChoice) {
  const match = options.find(
    (option) =>
      option.verified &&
      !option.blocked &&
      ((option.id === "own" && preference === "own") ||
        (option.id !== "own" &&
          ((option.account === "signedIn" && option.cost._tag === "Subscription") ||
            (option.account === "local" && option.cost._tag === "Free")))) &&
      (preference === "automatic" || preference === option.id),
  );
  return match?.id ?? null;
}
