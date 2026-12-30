import type { Thinking, Tool, ToolOption, Tools } from "@magpiecut/core";
import { isEditingTool, isToolOptionSelectable } from "./tool-rules.ts";

export type ModelChoice = { tool: Tool; model: string | null; thinking: Thinking | null };

export function modelSteps(
  options: ReadonlyArray<ToolOption>,
  current: Tools["plan"] | ModelChoice,
) {
  const tools = options.filter(isEditingTool).filter(isToolOptionSelectable);
  const tool = tools.find((item) => item.id === current?.tool);
  const models = tool?.models ?? [];
  const model = models.find((item) => item.id === current?.model);
  const levels = model?.thinking ?? [];

  function choose(step: "tool" | "model" | "thinking", value: string): ModelChoice | undefined {
    if (step === "tool") {
      const next = tools.find((item) => item.id === value);
      // A null model asks the desktop for this tool's suggestion for the job.
      return next && { tool: next.id, model: null, thinking: null };
    }
    if (!tool) {
      return undefined;
    }
    if (step === "model") {
      const next = models.find((item) => item.id === value);
      const level = current?.thinking;
      return (
        next && {
          tool: tool.id,
          model: next.id,
          thinking: level && next.thinking.includes(level) ? level : null,
        }
      );
    }
    const thinking = levels.find((level) => level === value);
    if (!model || !levels.length || (!thinking && value !== "automatic")) {
      return undefined;
    }
    return { tool: tool.id, model: model.id, thinking: thinking ?? null };
  }
  return { tools, tool, models, model, levels, choose };
}
