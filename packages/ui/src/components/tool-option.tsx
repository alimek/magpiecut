import { Radio, RadioGroup, RadioIndicator } from "@ui-sdk/react/radio";
import type { ReactNode } from "react";
import { AlertCircleIcon, AlertTriangleIcon, ExternalLinkIcon, InfoIcon } from "../icons.tsx";
import { cx } from "../internal/cx.ts";
import { Badge } from "./badge.tsx";
import type { BadgeTone } from "./badge.tsx";
import { Button } from "./button.tsx";

export type ToolOptionReasonTone = "neutral" | "warning" | "danger";

export interface ToolOptionListProps {
  readonly value: string | null;
  readonly onValueChange: (value: string) => void;
  readonly ariaLabel: string;
  readonly children: ReactNode;
  readonly className?: string;
}

export function ToolOptionList({
  value,
  onValueChange,
  ariaLabel,
  children,
  className,
}: ToolOptionListProps) {
  return (
    <RadioGroup
      aria-label={ariaLabel}
      value={value}
      onValueChange={(next) => {
        if (next !== null) {
          onValueChange(next);
        }
      }}
      className={cx("flex flex-col gap-2", className)}
    >
      {children}
    </RadioGroup>
  );
}

export interface ToolOptionProps {
  readonly value: string;
  readonly name: string;
  readonly badge?: string;
  readonly badgeTone?: BadgeTone;
  readonly cost: string;
  readonly detail?: string;
  readonly reason?: string;
  readonly reasonTone?: ToolOptionReasonTone;
  readonly disabled?: boolean;
  readonly actionLabel?: string;
  readonly onAction?: () => void;
  readonly externalAction?: boolean;
  readonly className?: string;
}

const REASON_TONES: Record<ToolOptionReasonTone, string> = {
  neutral: "text-muted",
  warning: "text-warning-ink",
  danger: "text-danger-ink",
};

function renderReasonIcon(tone: ToolOptionReasonTone) {
  switch (tone) {
    case "danger":
      return <AlertCircleIcon size={13} className="mt-0.5 shrink-0 text-danger" />;
    case "warning":
      return <AlertTriangleIcon size={13} className="mt-0.5 shrink-0 text-warning" />;
    case "neutral":
      return <InfoIcon size={13} className="mt-0.5 shrink-0 text-muted" />;
  }
}

export function ToolOption({
  value,
  name,
  badge,
  badgeTone = "neutral",
  cost,
  detail,
  reason,
  reasonTone = "warning",
  disabled = false,
  actionLabel,
  onAction,
  externalAction = false,
  className,
}: ToolOptionProps) {
  return (
    <div
      className={cx(
        "flex items-center justify-between gap-3 rounded-lg border transition-colors duration-100 motion-reduce:transition-none",
        disabled
          ? "border-border-subtle bg-panel"
          : "border-border bg-card hover:not-has-data-checked:border-border-strong has-data-checked:border-primary has-data-checked:bg-elevated",
        className,
      )}
    >
      <Radio
        value={value}
        disabled={disabled}
        className={cx(
          "group flex min-w-0 flex-1 items-start gap-3 rounded-lg border-0 bg-transparent p-3 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus",
          disabled ? "cursor-not-allowed opacity-70" : "cursor-pointer",
        )}
      >
        <span
          aria-hidden="true"
          className="mt-0.5 inline-flex size-4 shrink-0 items-center justify-center rounded-full border border-border-strong bg-input transition-colors duration-100 group-data-checked:border-primary group-data-checked:bg-primary motion-reduce:transition-none"
        >
          <RadioIndicator className="size-1.5 rounded-full bg-primary-ink" />
        </span>

        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex flex-wrap items-center gap-2">
            <span className="text-md font-semibold text-ink">{name}</span>
            {badge ? <Badge tone={badgeTone}>{badge}</Badge> : null}
          </span>
          <span className="text-xs text-secondary">{cost}</span>
          {detail ? <span className="text-xs text-muted">{detail}</span> : null}
          {reason ? (
            <span className={cx("mt-1 flex items-start gap-1.5 text-xs", REASON_TONES[reasonTone])}>
              {renderReasonIcon(reasonTone)}
              <span className="min-w-0 flex-1">{reason}</span>
            </span>
          ) : null}
        </span>
      </Radio>

      {actionLabel && onAction ? (
        <div className="shrink-0 pr-3">
          <Button
            size="sm"
            variant="secondary"
            trailingIcon={externalAction ? <ExternalLinkIcon size={13} /> : undefined}
            aria-label={`${actionLabel}: ${name}`}
            onClick={onAction}
          >
            {actionLabel}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
