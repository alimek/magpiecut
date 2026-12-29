import type { CliTool, Thinking } from "@magpiecut/core";

export function modelArgs(tool: CliTool, model?: string, thinking?: Thinking) {
  if (tool === "antigravity") {
    return model ? ["--model", thinking ? model + "-" + thinking : model] : [];
  }
  const args = model ? ["--model", model] : [];
  if (thinking) {
    if (tool === "claude") {
      args.push("--effort", thinking);
    } else {
      args.push("--config", "model_reasoning_effort=" + JSON.stringify(thinking));
    }
  }
  return args;
}
