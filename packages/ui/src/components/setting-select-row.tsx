import type { ReactNode } from "react";
import { AlertCircleIcon, AlertTriangleIcon, ExternalLinkIcon, InfoIcon } from "../icons.tsx";
import { cx } from "../internal/cx.ts";
import { Button } from "./button.tsx";
import { Select } from "./select.tsx";
import type { SelectEntry } from "./select.tsx";

export type SettingStatusTone = "neutral" | "warning" | "danger";

export interface SettingStatus {
  readonly tone: SettingStatusTone;
  readonly message: string;
  readonly actionLabel?: string;
  readonly onAction?: () => void;
  readonly externalAction?: boolean;
}

export interface SettingSelectRowProps {
  readonly title: string;
  readonly hint: string;
  readonly options: ReadonlyArray<SelectEntry>;
  readonly value: string;
  readonly onValueChange: (value: string) => void;
  readonly disabled?: boolean;
  readonly status?: SettingStatus | null;
  readonly className?: string;
}

const STATUS_TONES: Record<SettingStatusTone, string> = {
  neutral: "border-border-subtle bg-panel text-secondary",
  warning: "border-warning/40 bg-warning-bg text-warning-ink",
  danger: "border-danger/40 bg-danger-bg text-danger-ink",
};

function renderStatusIcon(tone: SettingStatusTone) {
  switch (tone) {
    case "danger":
      return <AlertCircleIcon size={14} className="mt-0.5 shrink-0 text-danger" />;
    case "warning":
      return <AlertTriangleIcon size={14} className="mt-0.5 shrink-0 text-warning" />;
    case "neutral":
      return <InfoIcon size={14} className="mt-0.5 shrink-0 text-secondary" />;
  }
}

export function SettingSelectRow({
  title,
  hint,
  options,
  value,
  onValueChange,
  disabled = false,
  status,
  className,
}: SettingSelectRowProps) {
  return (
    <SettingRow title={title} hint={hint} status={status ?? null} className={className} inline>
      <Select
        embedded
        ariaLabel={title}
        options={options}
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        className="w-60 shrink-0"
      />
    </SettingRow>
  );
}

export function SettingRow({
  title,
  hint,
  children,
  status,
  className,
  inline,
}: {
  title: string;
  hint: string;
  children: ReactNode;
  status: SettingStatus | null;
  className?: string | undefined;
  inline?: boolean;
}) {
  return (
    <div
      role="group"
      aria-label={title}
      className={cx("flex flex-col gap-2 px-4 py-2.5", className)}
    >
      <div
        className={
          inline ? "flex flex-wrap items-center justify-between gap-3" : "flex flex-col gap-2"
        }
      >
        <div className="min-w-0 flex-1">
          <div className="text-md font-medium text-ink">{title}</div>
          <div className="mt-0.5 text-xs text-muted">{hint}</div>
        </div>
        {children}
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
              aria-label={`${status.actionLabel}: ${title}`}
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
