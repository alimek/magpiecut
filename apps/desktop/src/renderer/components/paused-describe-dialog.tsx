import type { ToolId, ToolOption as CoreToolOption } from "@magpiecut/core";
import { Button, Dialog, ToolOption, ToolOptionList } from "@magpiecut/ui";
import type { ToolOptionReasonTone } from "@magpiecut/ui";
import { useState } from "react";
import type { Messages } from "../i18n/index.ts";
import type { PausedJobModel, PausedOptionReason } from "../rules/tool-rules.ts";

export interface PausedDescribeDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly model: PausedJobModel;
  readonly describedCount: number;
  readonly remainingCount: number;
  readonly busy: boolean;
  readonly onContinueWithTool: (toolId: ToolId) => void;
  readonly onRetryTool: (toolId: ToolId) => void;
  readonly onOpenToolGuide: (toolId: ToolId) => void;
  readonly t: Messages;
}

function formatCost(option: CoreToolOption, t: Messages): string {
  if (option.cost._tag === "Free") {
    return t.footage.paused.costFree;
  }
  if (option.cost._tag === "PerUse") {
    return t.footage.paused.costPerUse;
  }
  return option.mayIncludeQuota
    ? t.footage.paused.costSubscriptionQuota
    : t.footage.paused.costSubscription;
}

function formatCopies(option: CoreToolOption, t: Messages): string | undefined {
  if (option.blocked === "missing") {
    return undefined;
  }
  return t.footage.paused.copies[option.copies];
}

function toneForReason(reason: PausedOptionReason): ToolOptionReasonTone {
  if (reason === "failed") {
    return "danger";
  }
  if (reason === "missing" || reason === "incompatible" || reason === "unverified") {
    return "neutral";
  }
  return "warning";
}

export function PausedDescribeDialog({
  describedCount,
  remainingCount,
  ...props
}: PausedDescribeDialogProps) {
  const { t, model } = props;
  const text = t.footage.paused;
  return (
    <PausedJobDialog
      {...props}
      title={text.dialogTitle}
      description={text.dialogDescription(
        model.failedToolName,
        text.reasons[model.failureReason],
        describedCount,
        remainingCount,
      )}
      groupLabel={text.toolsGroupLabel}
      dismiss={text.keepWhatsDone}
    />
  );
}

type PausedJobDialogProps = Omit<PausedDescribeDialogProps, "describedCount" | "remainingCount"> & {
  readonly title: string;
  readonly description: string;
  readonly groupLabel: string;
  readonly dismiss: string;
  readonly trigger?: React.ReactElement;
};

export function PausedJobDialog({
  open,
  onOpenChange,
  model,
  busy,
  onContinueWithTool,
  onRetryTool,
  onOpenToolGuide,
  title,
  description,
  groupLabel,
  dismiss,
  trigger,
  t,
}: PausedJobDialogProps) {
  const [selectedId, setSelectedId] = useState<ToolId | null>(null);

  const effectiveSelectedId =
    selectedId !== null &&
    model.options.some((entry) => entry.option.id === selectedId && entry.selectable)
      ? selectedId
      : model.defaultSelection;

  const selectedChoice = model.options.find(
    (entry) => entry.option.id === effectiveSelectedId && entry.selectable,
  );

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      {...(trigger && { trigger })}
      title={title}
      description={description}
      closeLabel={t.common.close}
      size="md"
      footer={
        <div className="flex w-full flex-wrap items-center justify-end gap-2">
          <Button
            variant={selectedChoice ? "ghost" : "primary"}
            onClick={() => onOpenChange(false)}
          >
            {dismiss}
          </Button>
          {selectedChoice ? (
            <Button
              variant="primary"
              disabled={busy}
              onClick={() => {
                if (selectedChoice.isFailedTool) {
                  onRetryTool(selectedChoice.option.id);
                } else {
                  onContinueWithTool(selectedChoice.option.id);
                }
              }}
            >
              {selectedChoice.isFailedTool
                ? t.footage.paused.tryAgainWith(selectedChoice.option.name)
                : t.footage.paused.continueWith(selectedChoice.option.name)}
            </Button>
          ) : null}
        </div>
      }
    >
      <ToolOptionList
        ariaLabel={groupLabel}
        value={selectedChoice?.option.id ?? null}
        onValueChange={(value) => {
          const match = model.options.find(
            (entry) => entry.option.id === value && entry.selectable,
          );
          if (match) {
            setSelectedId(match.option.id);
          }
        }}
      >
        {model.options.map((choice) => {
          const { option, isFailedTool, selectable, reason, guideToolId } = choice;
          const detail = formatCopies(option, t);
          return (
            <ToolOption
              key={option.id}
              value={option.id}
              name={option.name}
              {...(isFailedTool
                ? { badge: t.footage.paused.stoppedHereBadge, badgeTone: "warning" as const }
                : null)}
              cost={formatCost(option, t)}
              {...(detail ? { detail } : null)}
              {...(reason
                ? {
                    reason: t.footage.paused.reasons[reason],
                    reasonTone: toneForReason(reason),
                  }
                : null)}
              disabled={!selectable}
              {...(guideToolId
                ? {
                    actionLabel: t.settings.installGuideAction,
                    onAction: () => onOpenToolGuide(guideToolId),
                    externalAction: true,
                  }
                : null)}
            />
          );
        })}
      </ToolOptionList>

      {!selectedChoice ? (
        <p className="m-0 text-xs text-secondary">{t.footage.paused.noReadyToolsNote}</p>
      ) : null}
    </Dialog>
  );
}
