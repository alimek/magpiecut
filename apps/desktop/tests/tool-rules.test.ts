import { modelSteps } from "../src/renderer/rules/model-steps.ts";
import { toolGuideUrl } from "@magpiecut/ai";
import type { ToolOption, Tools } from "@magpiecut/core";
import { describe, expect, it } from "vite-plus/test";
import {
  buildPausedJobModel,
  buildToolJobRowModel,
  getJobBlockReason,
  getToolLineState,
  isToolOptionSelectable,
  parseToolChoiceValue,
} from "../src/renderer/rules/tool-rules";
import type { ToolJob } from "../src/renderer/rules/tool-rules";

const baseOption: ToolOption = {
  id: "claude",
  name: "Claude Code",
  version: "2.1.358",
  command: "claude",
  installUrl: "https://code.claude.com/docs/en/setup",
  verified: true,
  account: "signedIn",
  cost: { _tag: "Subscription" },
  mayIncludeQuota: false,
  copies: "noSession",
  blocked: null,
};

const codexReady: ToolOption = {
  ...baseOption,
  id: "codex",
  name: "Codex",
  command: "codex",
  installUrl: "https://developers.openai.com/codex/cli/",
};

const unverifiedOption: ToolOption = {
  ...baseOption,
  id: "elevenlabs",
  name: "ElevenLabs",
  command: "elevenlabs",
  installUrl: "https://github.com/elevenlabs/cli",
  verified: false,
  cost: { _tag: "PerUse" },
  blocked: "unverified",
};

describe("choosing a model", () => {
  const options: Array<ToolOption> = [
    baseOption,
    {
      ...codexReady,
      models: [
        { id: "one", name: "One", thinking: ["low", "high"] },
        { id: "two", name: "Two", thinking: ["high"] },
        { id: "three", name: "Three", thinking: ["low"] },
      ],
    },
    { ...baseOption, id: "own", models: [{ id: "local", name: "Local", thinking: [] }] },
    { ...baseOption, id: "antigravity", blocked: "missing" },
  ];
  const steps = modelSteps(options, { tool: "codex", model: "one", thinking: "high" });
  it("requests a fresh suggestion on tool change and limits the next lists to that tool and model", () => {
    expect(steps.choose("tool", "claude")).toEqual({ tool: "claude", model: null, thinking: null });
    expect(steps.choose("tool", "antigravity")).toBeUndefined();
    expect(steps.choose("model", "local")).toBeUndefined();
    expect(steps.levels).toEqual(["low", "high"]);
    expect(steps.choose("thinking", "max")).toBeUndefined();
    expect(steps.choose("thinking", "automatic")).toEqual({
      tool: "codex",
      model: "one",
      thinking: null,
    });
    expect(modelSteps(options, { tool: "own", model: "local" }).levels).toEqual([]);
  });
  it("keeps a supported level and otherwise goes back to automatic", () => {
    expect(steps.choose("model", "two")).toEqual({ tool: "codex", model: "two", thinking: "high" });
    expect(steps.choose("model", "three")).toEqual({
      tool: "codex",
      model: "three",
      thinking: null,
    });
  });
});

describe("tool guide allow-list", () => {
  it("only returns official HTTPS URLs for verified tools", () => {
    expect(toolGuideUrl("claude")).toMatch(/^https:\/\//u);
    expect(toolGuideUrl("codex")).toMatch(/^https:\/\//u);
    expect(toolGuideUrl("antigravity")).toMatch(/^https:\/\//u);
    expect(toolGuideUrl("macos")).toMatch(/^https:\/\//u);
    expect(toolGuideUrl("elevenlabs")).toBeUndefined();
    expect(toolGuideUrl("minimax")).toBeUndefined();
    expect(toolGuideUrl("piper")).toBeUndefined();
    expect(toolGuideUrl("openai")).toBeUndefined();
    expect(toolGuideUrl("runway")).toBeUndefined();
  });
});

describe("tool job row rules", () => {
  it("never offers unverified tools or tools billed per use", () => {
    const perUseCodex: ToolOption = {
      ...codexReady,
      cost: { _tag: "PerUse" },
      blocked: "checkAccount",
    };
    const job: ToolJob = {
      role: "pictures",
      preference: "automatic",
      selected: null,
      options: [perUseCodex, unverifiedOption],
      lastFailure: null,
    };

    const model = buildToolJobRowModel("pictures", job);
    expect(model.verifiedOptions.map((o) => o.id)).toEqual(["codex"]);
    expect(isToolOptionSelectable(perUseCodex)).toBe(false);
    expect(isToolOptionSelectable(unverifiedOption)).toBe(false);
    expect(model.problem).toEqual({
      kind: "perUse",
      tool: perUseCodex,
      hasReadyAlternative: false,
    });
    expect(parseToolChoiceValue("codex", model.verifiedOptions)).toBeUndefined();
    expect(parseToolChoiceValue("elevenlabs", model.verifiedOptions)).toBeUndefined();
    expect(parseToolChoiceValue("automatic", model.verifiedOptions)).toBe("automatic");
    expect(parseToolChoiceValue("off", model.verifiedOptions)).toBeNull();
  });

  it("reports a last failure even when the tool remains installed, and notes ready alternatives", () => {
    const job: ToolJob = {
      role: "plan",
      preference: "automatic",
      selected: "claude",
      options: [baseOption, codexReady],
      lastFailure: { tool: "claude", reason: "limitReached" },
    };

    const model = buildToolJobRowModel("plan", job);
    expect(model.selectedOption?.id).toBe("claude");
    expect(model.problem).toEqual({
      kind: "limitReached",
      tool: baseOption,
      hasReadyAlternative: true,
    });
    expect(parseToolChoiceValue("codex", model.verifiedOptions)).toBe("codex");
  });

  it("prefers reporting an installed-but-blocked tool over saying nothing is installed", () => {
    const missingClaude: ToolOption = { ...baseOption, version: null, blocked: "missing" };
    const signedOutCodex: ToolOption = {
      ...codexReady,
      account: "signedOut",
      blocked: "signedOut",
    };
    const job: ToolJob = {
      role: "describe",
      preference: "automatic",
      selected: null,
      options: [missingClaude, signedOutCodex],
      lastFailure: null,
    };

    const model = buildToolJobRowModel("describe", job);
    expect(model.problem).toEqual({
      kind: "signedOut",
      tool: signedOutCodex,
      hasReadyAlternative: false,
    });
  });

  it("offers an install guide when all verified tools for a job are missing or a tool is incompatible", () => {
    const missingClaude: ToolOption = { ...baseOption, version: null, blocked: "missing" };
    const missingCodex: ToolOption = { ...codexReady, version: null, blocked: "missing" };
    const allMissing: ToolJob = {
      role: "describe",
      preference: "automatic",
      selected: null,
      options: [missingClaude, missingCodex],
      lastFailure: null,
    };
    expect(buildToolJobRowModel("describe", allMissing).problem).toEqual({
      kind: "missingAll",
      hasReadyAlternative: false,
      guideToolId: "claude",
    });

    const outdatedClaude: ToolOption = { ...baseOption, blocked: "incompatible" };
    const incompatibleJob: ToolJob = {
      role: "describe",
      preference: "claude",
      selected: null,
      options: [outdatedClaude, codexReady],
      lastFailure: null,
    };
    expect(buildToolJobRowModel("describe", incompatibleJob).problem).toEqual({
      kind: "incompatible",
      tool: outdatedClaude,
      hasReadyAlternative: true,
      guideToolId: "claude",
    });
  });

  it("reports no problem when the job is turned off", () => {
    const job: ToolJob = {
      role: "pictures",
      preference: null,
      selected: null,
      options: [{ ...codexReady, version: null, blocked: "missing" }],
      lastFailure: null,
    };
    const model = buildToolJobRowModel("pictures", job);
    expect(model.isOff).toBe(true);
    expect(model.selectValue).toBe("off");
    expect(model.problem).toBeNull();
  });
});

describe("job readiness and paused describing rules", () => {
  it("explains when an installed tool can plan but cannot describe", () => {
    const tools: Tools = {
      installed: [
        {
          id: "claude",
          canAnswerAsJson: true,
          canLookAtPictures: false,
          canMakePictures: false,
        },
      ],
      describe: null,
      plan: { tool: "claude", model: "opus" },
      pictures: null,
      jobs: [
        {
          role: "describe",
          preference: "automatic",
          selected: null,
          options: [{ ...baseOption, version: null, blocked: "missing" }],
          lastFailure: null,
        },
        {
          role: "plan",
          preference: "automatic",
          selected: "claude",
          options: [baseOption],
          lastFailure: null,
        },
      ],
    };

    expect(getJobBlockReason("describe", tools, true)).toEqual({
      kind: "roleUnsupported",
      action: "settings",
      guideToolId: "claude",
    });
    expect(getJobBlockReason("plan", tools, true)).toBeNull();
  });

  it("explains when a job is turned off or has a blocked tool", () => {
    const signedOutClaude: ToolOption = {
      ...baseOption,
      account: "signedOut",
      blocked: "signedOut",
    };
    const tools: Tools = {
      installed: [
        { id: "claude", canAnswerAsJson: true, canLookAtPictures: true, canMakePictures: false },
      ],
      describe: null,
      plan: null,
      pictures: null,
      jobs: [
        {
          role: "describe",
          preference: null,
          selected: null,
          options: [baseOption],
          lastFailure: null,
        },
        {
          role: "plan",
          preference: "automatic",
          selected: null,
          options: [signedOutClaude],
          lastFailure: null,
        },
      ],
    };

    expect(getJobBlockReason("describe", tools, true)).toEqual({
      kind: "turnedOff",
      action: "settings",
    });
    expect(getJobBlockReason("plan", tools, true)).toEqual({
      kind: "signedOut",
      toolName: "Claude Code",
      action: "settings",
    });
    expect(getJobBlockReason("plan", tools, false)).toBeNull();
  });

  it("does not offer retry for an expired sign-in before discovery updates", () => {
    const tools: Tools = {
      installed: [],
      plan: { tool: "claude", model: "opus" },
      describe: null,
      pictures: null,
      jobs: [
        {
          role: "plan",
          preference: "claude",
          selected: "claude",
          options: [baseOption],
          lastFailure: null,
        },
      ],
    };
    expect(
      buildPausedJobModel("plan", tools, { tool: "claude", reason: "signedOut" }),
    ).toMatchObject({
      defaultSelection: null,
      options: [{ selectable: false, reason: "signedOut" }],
    });
  });

  it("builds a paused describing model preferring a ready alternative without auto-switching", () => {
    const missingAntigravity: ToolOption = {
      ...baseOption,
      id: "antigravity",
      name: "Antigravity",
      command: "agy",
      version: null,
      blocked: "missing",
    };
    const tools: Tools = {
      installed: [
        { id: "claude", canAnswerAsJson: true, canLookAtPictures: true, canMakePictures: false },
        { id: "codex", canAnswerAsJson: true, canLookAtPictures: true, canMakePictures: true },
      ],
      describe: { tool: "claude", model: "haiku" },
      plan: { tool: "claude", model: "opus" },
      pictures: "codex",
      jobs: [
        {
          role: "describe",
          preference: "automatic",
          selected: "claude",
          options: [baseOption, codexReady, missingAntigravity, unverifiedOption],
          lastFailure: { tool: "claude", reason: "limitReached" },
        },
      ],
    };

    const paused = buildPausedJobModel("describe", tools);
    expect(paused).not.toBeNull();
    expect(paused?.failedToolId).toBe("claude");
    expect(paused?.failureReason).toBe("limitReached");
    expect(paused?.defaultSelection).toBe("codex");
    expect(paused?.options.map((o) => o.option.id)).toEqual(["claude", "codex", "antigravity"]);
    expect(paused?.options[0]).toMatchObject({
      isFailedTool: true,
      reason: "limitReached",
    });
    expect(paused?.options[1]).toMatchObject({
      isFailedTool: false,
      selectable: true,
      reason: null,
    });
    expect(paused?.options[2]).toMatchObject({
      selectable: false,
      reason: "missing",
      guideToolId: "antigravity",
    });
  });

  it("leaves defaultSelection null when no verified tool can run", () => {
    const signedOutClaude: ToolOption = {
      ...baseOption,
      account: "signedOut",
      blocked: "signedOut",
    };
    const perUseCodex: ToolOption = {
      ...codexReady,
      cost: { _tag: "PerUse" },
      blocked: "checkAccount",
    };
    const tools: Tools = {
      installed: [
        { id: "claude", canAnswerAsJson: true, canLookAtPictures: true, canMakePictures: false },
      ],
      describe: null,
      plan: null,
      pictures: null,
      jobs: [
        {
          role: "describe",
          preference: "automatic",
          selected: null,
          options: [signedOutClaude, perUseCodex],
          lastFailure: { tool: "claude", reason: "signedOut" },
        },
      ],
    };

    const paused = buildPausedJobModel("describe", tools);
    expect(paused?.defaultSelection).toBeNull();
    expect(paused?.options[1]?.reason).toBe("perUse");
  });
});

describe("tool line rules", () => {
  it("reports subscription only when Tools.jobs confirms a verified signed-in subscription", () => {
    const tools: Tools = {
      installed: [
        { id: "claude", canAnswerAsJson: true, canLookAtPictures: true, canMakePictures: false },
      ],
      describe: { tool: "claude", model: "haiku" },
      plan: { tool: "claude", model: "opus" },
      pictures: null,
      jobs: [
        {
          role: "describe",
          preference: "automatic",
          selected: "claude",
          options: [baseOption],
          lastFailure: null,
        },
        {
          role: "plan",
          preference: "automatic",
          selected: "claude",
          options: [{ ...baseOption, account: "unknown" }],
          lastFailure: null,
        },
      ],
    };

    expect(getToolLineState("describe", tools, false)).toEqual({ status: "checking" });
    expect(getToolLineState("describe", tools, true)).toEqual({
      status: "ready",
      toolId: "claude",
      toolName: "Claude Code",
      cost: "subscription",
    });
    expect(getToolLineState("plan", tools, true)).toEqual({
      status: "ready",
      toolId: "claude",
      toolName: "Claude Code",
      cost: "unknown",
    });
  });

  it("never claims a subscription when Tools.jobs is missing, and reports blocked reasons", () => {
    const withoutJobs: Tools = {
      installed: [
        { id: "claude", canAnswerAsJson: true, canLookAtPictures: true, canMakePictures: false },
      ],
      describe: { tool: "claude", model: "haiku" },
      plan: null,
      pictures: null,
    };

    expect(getToolLineState("describe", withoutJobs, true)).toEqual({
      status: "ready",
      toolId: "claude",
      cost: "unknown",
    });
    expect(getToolLineState("plan", withoutJobs, true)).toEqual({
      status: "blocked",
      reason: { kind: "checkAccount", action: "settings" },
    });
  });

  it("reports free local and per-use billing accurately from ToolOption.cost", () => {
    const freeOption: ToolOption = {
      ...baseOption,
      account: "local",
      cost: { _tag: "Free" },
    };
    const perUseOption: ToolOption = {
      ...codexReady,
      cost: { _tag: "PerUse" },
    };
    const tools: Tools = {
      installed: [
        { id: "claude", canAnswerAsJson: true, canLookAtPictures: true, canMakePictures: false },
        { id: "codex", canAnswerAsJson: true, canLookAtPictures: true, canMakePictures: true },
      ],
      describe: { tool: "claude", model: "haiku" },
      plan: { tool: "codex", model: "default" },
      pictures: null,
      jobs: [
        {
          role: "describe",
          preference: "claude",
          selected: "claude",
          options: [freeOption],
          lastFailure: null,
        },
        {
          role: "plan",
          preference: "codex",
          selected: "codex",
          options: [perUseOption],
          lastFailure: null,
        },
      ],
    };

    expect(getToolLineState("describe", tools, true)).toEqual({
      status: "ready",
      toolId: "claude",
      toolName: "Claude Code",
      cost: "free",
    });
    expect(getToolLineState("plan", tools, true)).toEqual({
      status: "ready",
      toolId: "codex",
      toolName: "Codex",
      cost: "perUse",
    });
  });
});
