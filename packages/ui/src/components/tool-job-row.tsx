import { AlertCircleIcon, AlertTriangleIcon, ExternalLinkIcon, InfoIcon } from "../icons.tsx";
import { cx } from "../internal/cx.ts";
import { Button } from "./button.tsx";
import { Select } from "./select.tsx";
import type { SelectEntry } from "./select.tsx";

export type ToolJobStatusTone = "neutral" | "warning" | "danger";

export interface ToolJobStatus {
  readonly tone: ToolJobStatusTone;
  readonly message: string;
  readonly actionLabel?: string;
  readonly onAction?: () => void;
  readonly externalAction?: boolean;
}

export interface ToolJobRowProps {
  readonly jobLabel: string;
  readonly chosenLabel: string;
  readonly chosenTone?: "default" | "muted" | "warning";
  readonly selectLabel: string;
  readonly options: ReadonlyArray<SelectEntry>;
  readonly value: string;
  readonly onValueChange: (value: string) => void;
  readonly disabled?: boolean;
  readonly status?: ToolJobStatus | null;
  readonly className?: string;
}

const CHOSEN_TONES = {
  default: "text-secondary",
  muted: "text-muted",
  warning: "text-warning-ink",
} as const;

const STATUS_TONES: Record<ToolJobStatusTone, string> = {
  neutral: "border-border-subtle bg-panel text-secondary",
  warning: "border-warning/40 bg-warning-bg text-warning-ink",
  danger: "border-danger/40 bg-danger-bg text-danger-ink",
};

function renderStatusIcon(tone: ToolJobStatusTone) {
  switch (tone) {
    case "danger":
      return <AlertCircleIcon size={14} className="mt-0.5 shrink-0 text-danger" />;
    case "warning":
      return <AlertTriangleIcon size={14} className="mt-0.5 shrink-0 text-warning" />;
    case "neutral":
      return <InfoIcon size={14} className="mt-0.5 shrink-0 text-secondary" />;
  }
}

export function ToolJobRow({
  jobLabel,
  chosenLabel,
  chosenTone = "default",
  selectLabel,
  options,
  value,
  onValueChange,
  disabled = false,
  status,
  className,
}: ToolJobRowProps) {
  return (
    <div className={cx("flex flex-col gap-2 py-3 first:pt-0 last:pb-0", className)}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="text-md font-medium text-ink">{jobLabel}</div>
          <div className={cx("mt-0.5 truncate text-xs", CHOSEN_TONES[chosenTone])}>
            {chosenLabel}
          </div>
        </div>
        <Select
          size="sm"
          ariaLabel={selectLabel}
          options={options}
          value={value}
          onValueChange={onValueChange}
          disabled={disabled}
          className="w-48 shrink-0"
        />
      </div>

      {status ? (
        <div
          role={status.tone === "danger" || status.tone === "warning" ? "status" : undefined}
          className={cx(
            "flex flex-wrap items-center justify-between gap-2 rounded-md border px-2.5 py-2 text-xs",
            STATUS_TONES[status.tone],
          )}
        >
          <div className="flex min-w-0 flex-1 items-start gap-2">
            {renderStatusIcon(status.tone)}
            <span className="min-w-0 flex-1">{status.message}</span>
          </div>
          {status.actionLabel && status.onAction ? (
            <Button
              size="sm"
              variant="secondary"
              trailingIcon={status.externalAction ? <ExternalLinkIcon size={13} /> : undefined}
              aria-label={`${status.actionLabel}: ${jobLabel}`}
              onClick={status.onAction}
              className="shrink-0"
            >
              {status.actionLabel}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
