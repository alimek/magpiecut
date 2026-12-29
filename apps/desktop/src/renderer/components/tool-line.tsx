import type { DescriptionQuality, ToolId, Tools } from "@magpiecut/core";
import { AlertTriangleIcon, Button } from "@magpiecut/ui";
import type { Messages } from "../i18n/index.ts";
import { getToolLineState } from "../rules/tool-rules.ts";

type ToolLineJob =
  | {
      readonly kind: "describe";
      readonly count: number;
      readonly renew: number;
      readonly quality: DescriptionQuality;
    }
  | {
      readonly kind: "plan";
      readonly describedCount: number;
    }
  | {
      readonly kind: "revise";
    };

export interface ToolLineProps {
  readonly job: ToolLineJob;
  readonly tools: Tools;
  readonly toolsLoaded: boolean;
  readonly layout?: "inline" | "stacked";
  readonly fullWidthAction?: boolean;
  readonly onOpenSettings: () => void;
  readonly onOpenToolGuide: (toolId: ToolId) => void;
  readonly t: Messages;
}

/**
 * One truthful line explaining what leaves this Mac, which AI tool receives it and who pays —
 * or why no tool can run right now with a direct button to fix it.
 */
export function ToolLine({
  job,
  tools,
  toolsLoaded,
  layout = "stacked",
  fullWidthAction = false,
  onOpenSettings,
  onOpenToolGuide,
  t,
}: ToolLineProps) {
  const role = job.kind === "describe" ? "describe" : "plan";
  const state = getToolLineState(role, tools, toolsLoaded);

  if (state.status === "checking") {
    return <p className="m-0 text-xs text-muted">{t.tools.toolLine.checking}</p>;
  }

  if (state.status === "blocked") {
    const guideId = state.reason.action === "guide" ? state.reason.guideToolId : undefined;
    const reasonText = t.tools.blockReasons[state.reason.kind](role, state.reason.toolName);
    const action = (
      <Button
        size="sm"
        variant="secondary"
        className={fullWidthAction ? "w-full" : "shrink-0 self-start"}
        onClick={guideId ? () => onOpenToolGuide(guideId) : onOpenSettings}
      >
        {guideId ? t.tools.installGuide : t.common.openSettings}
      </Button>
    );

    if (layout === "inline") {
      return (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="m-0 flex min-w-0 flex-1 items-start gap-1.5 text-xs text-warning-ink">
            <AlertTriangleIcon size={14} className="mt-px shrink-0 text-warning" />
            <span>{reasonText}</span>
          </p>
          {action}
        </div>
      );
    }

    return (
      <div className="flex flex-col gap-2">
        <p className="m-0 flex items-start gap-1.5 text-xs text-warning-ink">
          <AlertTriangleIcon size={14} className="mt-px shrink-0 text-warning" />
          <span>{reasonText}</span>
        </p>
        {action}
      </div>
    );
  }

  const toolName = state.toolName ?? t.tools.fullNames[state.toolId];
  const baseText =
    job.kind === "describe"
      ? t.tools.toolLine.describe(job.count, job.renew, job.quality, toolName)
      : job.kind === "plan"
        ? t.tools.toolLine.plan(job.describedCount, toolName)
        : t.tools.toolLine.revise(toolName);
  const costText = state.cost === "unknown" ? "" : t.tools.toolLine.cost[state.cost];

  return (
    <p className="m-0 text-xs text-secondary">{costText ? `${baseText} ${costText}` : baseText}</p>
  );
}
