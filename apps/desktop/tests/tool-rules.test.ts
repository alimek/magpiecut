import { toolGuideUrl } from "@magpiecut/ai";
import type { ToolOption } from "@magpiecut/core";
import { describe, expect, it } from "vite-plus/test";
import {
  buildToolJobRowModel,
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
