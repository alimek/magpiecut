import type { Tool, ToolBlock, ToolChoice, ToolId, ToolOption, Tools } from "@magpiecut/core";

export const SETTINGS_JOB_ROLES = ["describe", "plan", "pictures", "speech"] as const;
export type SettingsJobRole = (typeof SETTINGS_JOB_ROLES)[number];

export type ToolJob = NonNullable<Tools["jobs"]>[number];

export const isEditingTool = (option: ToolOption): option is ToolOption & { id: Tool } =>
  option.verified &&
  (option.id === "own" ||
    option.id === "claude" ||
    option.id === "codex" ||
    option.id === "antigravity");

/** A tool can sign out between showing the editor and asking for consent. */
export function blockedCorrection(job: ToolJob | undefined, requested: Tool | null) {
  if (!job || job.preference === null) {
    return undefined;
  }
  const wanted = requested ?? job.lastFailure?.tool ?? job.preference;
  const blocked = job.options
    .filter(isEditingTool)
    .find(
      (item) =>
        (wanted === "automatic" || item.id === wanted) &&
        (item.blocked === "signedOut" || item.blocked === "limitReached"),
    );
  return blocked?.blocked ? { tool: blocked.id, reason: blocked.blocked } : undefined;
}

type ToolProblemKind =
  | "missingAll"
  | "missingChoice"
  | "incompatible"
  | "signedOut"
  | "limitReached"
  | "perUse"
  | "checkAccount"
  | "noVoices"
  | "failed";

export interface ToolJobProblem {
  readonly kind: ToolProblemKind;
  readonly tool?: ToolOption;
  readonly hasReadyAlternative: boolean;
  readonly guideToolId?: ToolId;
}

export interface ToolJobRowModel {
  readonly role: SettingsJobRole;
  readonly selectValue: string;
  readonly isOff: boolean;
  readonly verifiedOptions: ReadonlyArray<ToolOption>;
  readonly selectedOption: ToolOption | null;
  readonly problem: ToolJobProblem | null;
}

/**
 * Matches `selectTool` in `@magpiecut/core`: only verified, unblocked tools with either a
 * signed-in subscription or a free local provider can be chosen.
 */
export function isToolOptionSelectable(option: ToolOption): boolean {
  return (
    option.verified &&
    !option.blocked &&
    (option.id === "own" ||
      (option.account === "signedIn" && option.cost._tag === "Subscription") ||
      (option.account === "local" && option.cost._tag === "Free"))
  );
}

function problemFromReason(
  reason: ToolBlock,
  tool: ToolOption | undefined,
  hasReadyAlternative: boolean,
): ToolJobProblem {
  const guideToolId =
    reason === "missing" || reason === "incompatible" || reason === "noVoices"
      ? tool?.id
      : undefined;
  switch (reason) {
    case "missing":
      return {
        kind: "missingChoice",
        ...(tool && { tool }),
        hasReadyAlternative,
        ...(guideToolId && { guideToolId }),
      };
    case "incompatible":
      return {
        kind: "incompatible",
        ...(tool && { tool }),
        hasReadyAlternative,
        ...(guideToolId && { guideToolId }),
      };
    case "signedOut":
      return { kind: "signedOut", ...(tool && { tool }), hasReadyAlternative };
    case "limitReached":
      return { kind: "limitReached", ...(tool && { tool }), hasReadyAlternative };
    case "checkAccount":
      return {
        kind: tool?.cost._tag === "PerUse" ? "perUse" : "checkAccount",
        ...(tool && { tool }),
        hasReadyAlternative,
      };
    case "noVoices":
      return {
        kind: "noVoices",
        ...(tool && { tool }),
        hasReadyAlternative,
        ...(guideToolId && { guideToolId }),
      };
    case "failed":
    case "unverified":
      return { kind: "failed", ...(tool && { tool }), hasReadyAlternative };
  }
}

function problemFromOption(option: ToolOption, hasReadyAlternative: boolean): ToolJobProblem {
  if (option.id !== "own" && option.cost._tag === "PerUse") {
    return { kind: "perUse", tool: option, hasReadyAlternative };
  }
  return problemFromReason(option.blocked ?? "checkAccount", option, hasReadyAlternative);
}

/**
 * Computes the Settings row state for one job from what `Tools.jobs` actually reports.
 * Unverified tools are filtered out and never offered.
 */
export function buildToolJobRowModel(role: SettingsJobRole, job: ToolJob): ToolJobRowModel {
  const verifiedOptions = job.options.filter((option) => option.verified);
  const isOff = job.preference === null;
  const selectValue = isOff ? "off" : job.preference;
  const selectedOption = job.selected
    ? (verifiedOptions.find((option) => option.id === job.selected) ?? null)
    : null;

  if (isOff) {
    return {
      role,
      selectValue,
      isOff,
      verifiedOptions,
      selectedOption: null,
      problem: null,
    };
  }

  if (job.lastFailure) {
    const failedOption = verifiedOptions.find((option) => option.id === job.lastFailure?.tool);
    const hasReadyAlternative = verifiedOptions.some(
      (option) => isToolOptionSelectable(option) && option.id !== job.lastFailure?.tool,
    );
    return {
      role,
      selectValue,
      isOff,
      verifiedOptions,
      selectedOption,
      problem: problemFromReason(job.lastFailure.reason, failedOption, hasReadyAlternative),
    };
  }

  if (selectedOption) {
    return {
      role,
      selectValue,
      isOff,
      verifiedOptions,
      selectedOption,
      problem: null,
    };
  }

  if (job.preference !== "automatic") {
    const preferredOption = verifiedOptions.find((option) => option.id === job.preference);
    const hasReadyAlternative = verifiedOptions.some(
      (option) => isToolOptionSelectable(option) && option.id !== job.preference,
    );
    return {
      role,
      selectValue,
      isOff,
      verifiedOptions,
      selectedOption: null,
      problem: preferredOption
        ? problemFromOption(preferredOption, hasReadyAlternative)
        : {
            kind: "missingChoice",
            hasReadyAlternative,
          },
    };
  }

  // Automatic with nothing selected: prefer reporting an installed-but-blocked verified tool
  // over saying nothing is installed.
  const installedBlocked = verifiedOptions.find(
    (option) => option.id !== "own" && option.blocked !== "missing",
  );
  if (installedBlocked) {
    return {
      role,
      selectValue,
      isOff,
      verifiedOptions,
      selectedOption: null,
      problem: problemFromOption(installedBlocked, false),
    };
  }

  const firstGuideId = role === "speech" ? undefined : verifiedOptions[0]?.id;
  return {
    role,
    selectValue,
    isOff,
    verifiedOptions,
    selectedOption: null,
    problem: {
      kind: "missingAll",
      hasReadyAlternative: false,
      ...(firstGuideId && { guideToolId: firstGuideId }),
    },
  };
}

/**
 * Converts a Select option value back into a valid `ToolChoice`, rejecting unverified or
 * non-selectable options.
 */
export function parseToolChoiceValue(
  value: string,
  verifiedOptions: ReadonlyArray<ToolOption>,
): ToolChoice | undefined {
  if (value === "automatic") {
    return "automatic";
  }
  if (value === "off") {
    return null;
  }
  const match = verifiedOptions.find(
    (option) => option.id === value && isToolOptionSelectable(option),
  );
  return match?.id;
}

export type JobBlockReasonKind =
  | "turnedOff"
  | "roleUnsupported"
  | "missingAll"
  | "missingChoice"
  | "incompatible"
  | "signedOut"
  | "limitReached"
  | "perUse"
  | "checkAccount"
  | "failed";

export interface JobBlockReason {
  readonly kind: JobBlockReasonKind;
  readonly toolName?: string;
  readonly guideToolId?: ToolId;
  readonly action: "settings" | "guide";
}

/**
 * Explains why Describe or Build film cannot run right now and points to the direct fix.
 * Returns null while tools are still loading or when the job has a ready tool.
 */
export function getJobBlockReason(
  role: "describe" | "plan",
  tools: Tools,
  toolsLoaded: boolean,
): JobBlockReason | null {
  if (!toolsLoaded || tools[role] !== null) {
    return null;
  }

  const job = tools.jobs?.find((entry) => entry.role === role);
  if (job) {
    if (job.preference === null) {
      return { kind: "turnedOff", action: "settings" };
    }
    const model = buildToolJobRowModel(role, job);
    const problem = model.problem;
    if (!problem) {
      return { kind: "checkAccount", action: "settings" };
    }
    if (problem.kind === "missingAll" && tools.installed.length > 0) {
      return {
        kind: "roleUnsupported",
        action: "settings",
        ...(problem.guideToolId && { guideToolId: problem.guideToolId }),
      };
    }
    const kind: JobBlockReasonKind = problem.kind === "noVoices" ? "failed" : problem.kind;
    return {
      kind,
      ...(problem.tool && { toolName: problem.tool.name }),
      ...(problem.guideToolId && { guideToolId: problem.guideToolId }),
      action: problem.guideToolId && tools.installed.length === 0 ? "guide" : "settings",
    };
  }

  if (tools.installed.length === 0) {
    return { kind: "missingAll", action: "guide", guideToolId: "claude" };
  }
  const hasCapable = tools.installed.some((item) =>
    role === "describe" ? item.canLookAtPictures : item.canAnswerAsJson,
  );
  return {
    kind: hasCapable ? "checkAccount" : "roleUnsupported",
    action: "settings",
  };
}

export type PausedOptionReason = ToolBlock | "perUse" | null;

interface PausedToolChoice {
  readonly option: ToolOption;
  readonly isFailedTool: boolean;
  readonly selectable: boolean;
  readonly reason: PausedOptionReason;
  readonly guideToolId?: ToolId;
}

export interface PausedJobModel {
  readonly failedToolId: ToolId;
  readonly failedToolName: string;
  readonly failureReason: ToolBlock;
  readonly options: ReadonlyArray<PausedToolChoice>;
  readonly defaultSelection: ToolId | null;
}

/**
 * Builds the paused-job dialog model from `Tools.jobs` for a role that stopped with a failure.
 * Never includes unverified tools and never switches companies automatically.
 */
export function buildPausedJobModel(
  role: "describe" | "plan" | "pictures",
  tools: Tools,
  issue?: NonNullable<ToolJob["lastFailure"]>,
): PausedJobModel | null {
  const job = tools.jobs?.find((entry) => entry.role === role);
  // A skipped picture belongs to one cut, even after another job has succeeded.
  const failure = issue ?? job?.lastFailure;
  if (!job || !failure) {
    return null;
  }

  const { tool: failedToolId, reason: failureReason } = failure;
  const verifiedOptions = job.options.filter((option) => option.verified);
  const failedOption = verifiedOptions.find((option) => option.id === failedToolId);

  const options: ReadonlyArray<PausedToolChoice> = verifiedOptions.map((option) => {
    const isFailedTool = option.id === failedToolId;
    const selectable =
      isToolOptionSelectable(option) && !(isFailedTool && failureReason === "signedOut");
    const reason: PausedOptionReason =
      option.id !== "own" && option.cost._tag === "PerUse"
        ? "perUse"
        : (option.blocked ?? (isFailedTool ? failureReason : null));
    const guideToolId = reason === "missing" || reason === "incompatible" ? option.id : undefined;

    return {
      option,
      isFailedTool,
      selectable,
      reason,
      ...(guideToolId && { guideToolId }),
    };
  });

  const readyAlternative = options.find((item) => item.selectable && !item.isFailedTool);
  const retryableFailed = options.find((item) => item.selectable && item.isFailedTool);
  const defaultSelection = readyAlternative?.option.id ?? retryableFailed?.option.id ?? null;

  return {
    failedToolId,
    failedToolName: failedOption?.name ?? failedToolId,
    failureReason,
    options,
    defaultSelection,
  };
}

export type ToolLineCost = "subscription" | "free" | "perUse" | "unknown";

export type ToolLineState =
  | { readonly status: "checking" }
  | {
      readonly status: "ready";
      readonly toolId: Tool;
      readonly toolName?: string;
      readonly cost: ToolLineCost;
    }
  | {
      readonly status: "blocked";
      readonly reason: JobBlockReason;
    };

/**
 * Resolves what `ToolLine` can truthfully say for a job: which tool will receive the request and
 * who pays, or why no tool can run right now. Never claims a subscription unless `Tools.jobs`
 * reports a verified signed-in subscription option.
 */
export function getToolLineState(
  role: "describe" | "plan",
  tools: Tools,
  toolsLoaded: boolean,
): ToolLineState {
  if (!toolsLoaded) {
    return { status: "checking" };
  }

  const assignment = tools[role];
  if (assignment !== null) {
    const job = tools.jobs?.find((entry) => entry.role === role);
    const option = job?.options.find((entry) => entry.id === assignment.tool && entry.verified);
    let cost: ToolLineCost = "unknown";
    if (option) {
      if (option.cost._tag === "Subscription" && option.account === "signedIn") {
        cost = "subscription";
      } else if (option.cost._tag === "Free" && option.account === "local") {
        cost = "free";
      } else if (option.cost._tag === "PerUse") {
        cost = "perUse";
      }
    }
    return {
      status: "ready",
      toolId: assignment.tool,
      ...(option ? { toolName: option.name } : null),
      cost,
    };
  }

  const reason = getJobBlockReason(role, tools, toolsLoaded);
  return {
    status: "blocked",
    reason: reason ?? { kind: "checkAccount", action: "settings" },
  };
}
