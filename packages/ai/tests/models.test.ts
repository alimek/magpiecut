import { expect, it } from "vite-plus/test";
import { antigravityModels, codexModels } from "../src/find-tools.ts";
import { modelArgs } from "../src/model-args.ts";

it("offers visible Codex vision models with readable names and just the supported levels", () => {
  const model = {
    slug: "gpt-6.3-astra",
    display_name: "GPT-6.3-Astra",
    input_modalities: ["text", "image"],
    visibility: "list",
    supported_reasoning_levels: ["high", "none", "low", "high", "other"].map((effort) => ({
      effort,
    })),
  };
  expect(
    codexModels(
      JSON.stringify({
        models: [
          model,
          { ...model, visibility: "hide" },
          { ...model, input_modalities: ["text"] },
          {
            ...model,
            slug: "gpt-7-mini",
            display_name: "GPT-7 Mini",
            supported_reasoning_levels: [],
          },
        ],
      }),
    ),
  ).toEqual([
    { id: model.slug, name: "Astra 6.3", thinking: ["low", "high"] },
    { id: "gpt-7-mini", name: "Mini 7", thinking: [] },
  ]);
  expect(codexModels("broken cache")).toEqual([]);
});

it("groups only Gemini families, in catalogue order with levels from low to maximum", () => {
  expect(
    antigravityModels(
      [
        "Fetching available models...",
        "gemini-4-neon-high\tGemini Neon (High)",
        "gemini-pro-orchestrator-neon\tOrchestrator (Neon)",
        "claude-opus-5-low\tClaude Opus (Low)",
        "gemini-4-carbon-medium\tGemini Carbon (Medium)",
        "gemini-4-neon-xhigh\tGemini Neon (XHigh)",
        "gemini-4-neon-low\tGemini Neon (Low)",
        "gemini-4-neon-high\tGemini Neon (High)",
        "gemini-flash\tGemini Flash",
      ].join("\r\n"),
    ),
  ).toEqual([
    { id: "gemini-4-neon", name: "Gemini Neon", thinking: ["low", "high", "xhigh"] },
    { id: "gemini-4-carbon", name: "Gemini Carbon", thinking: ["medium"] },
    { id: "gemini-flash", name: "Gemini Flash", thinking: [] },
  ]);
});

it("sends a level in the form each CLI understands and leaves unspecified options alone", () => {
  expect(modelArgs("claude", "opus", "max")).toEqual(["--model", "opus", "--effort", "max"]);
  expect(modelArgs("codex", "gpt-7", "xhigh")).toEqual([
    "--model",
    "gpt-7",
    "--config",
    'model_reasoning_effort="xhigh"',
  ]);
  expect(modelArgs("antigravity", "gemini-4-neon", "medium")).toEqual([
    "--model",
    "gemini-4-neon-medium",
  ]);
  expect(modelArgs("codex", "gpt-7")).toEqual(["--model", "gpt-7"]);
  expect(modelArgs("claude", undefined, "low")).toEqual(["--effort", "low"]);
  expect(modelArgs("antigravity", undefined, "low")).toEqual([]);
});
