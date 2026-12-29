import type { Tool, ToolId } from "@magpiecut/core";
import { Button } from "@magpiecut/ui";
import { useState } from "react";
import { PausedJobDialog } from "./paused-describe-dialog.tsx";
import type { Messages } from "../i18n/index.ts";
import type { PausedJobModel } from "../rules/tool-rules.ts";

interface Props {
  readonly title: string;
  readonly description: string;
  readonly model: PausedJobModel;
  readonly onOpenToolGuide: (id: ToolId) => void;
  readonly onContinue: (tool: Tool) => Promise<boolean>;
  readonly t: Messages;
  readonly label: string;
  readonly disabled: boolean;
}

/** The choice stays here until Continue. Closing never changes a preference or starts work. */
export function ToolChoiceDialog({
  title,
  description,
  model,
  onOpenToolGuide,
  onContinue,
  t,
  label,
  disabled,
}: Props) {
  const [open, setOpen] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const start = async (tool: ToolId) => {
    if (
      waiting ||
      (tool !== "own" && tool !== "codex" && tool !== "claude" && tool !== "antigravity")
    ) {
      return;
    }
    setWaiting(true);
    const started = await onContinue(tool);
    setWaiting(false);
    if (started) {
      setOpen(false);
    }
  };
  return (
    <PausedJobDialog
      open={open}
      onOpenChange={setOpen}
      model={model}
      trigger={
        <Button size="sm" disabled={disabled}>
          {label}
        </Button>
      }
      title={title}
      description={description + " " + t.history.safe}
      groupLabel={title}
      dismiss={t.history.later}
      onOpenToolGuide={onOpenToolGuide}
      onContinueWithTool={(tool) => void start(tool)}
      onRetryTool={(tool) => void start(tool)}
      busy={disabled || waiting}
      t={t}
    />
  );
}
