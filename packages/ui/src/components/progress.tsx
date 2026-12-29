import {
  Progress as SdkProgress,
  ProgressIndicator,
  ProgressLabel,
  ProgressTrack,
  ProgressValue,
} from "@ui-sdk/react/progress";
import { cx } from "../internal/cx.ts";

export type ProgressTone = "positive" | "accent" | "neutral";

const PROGRESS_TONES: Record<ProgressTone, string> = {
  positive: "bg-positive",
  accent: "bg-change",
  neutral: "bg-primary",
};

export interface ProgressProps {
  /** Number between 0 and max, or null for indeterminate loading state. */
  readonly value: number | null;
  readonly max?: number;
  readonly label?: string;
  readonly ariaLabel?: string;
  /** Instead of the percentage. An empty one hides it, when the label already says how much. */
  readonly valueLabel?: string;
  readonly tone?: ProgressTone;
  readonly className?: string;
}

export function Progress({
  value,
  max = 100,
  label,
  ariaLabel,
  valueLabel,
  tone = "positive",
  className,
}: ProgressProps) {
  const percentage =
    value === null ? undefined : Math.max(0, Math.min(100, (value / Math.max(1, max)) * 100));

  return (
    <SdkProgress
      value={value}
      max={max}
      {...(ariaLabel !== undefined && !label ? { "aria-label": ariaLabel } : null)}
      className={cx("flex w-full flex-col gap-2", className)}
    >
      {label || valueLabel ? (
        <div className="flex items-baseline justify-between gap-2">
          {label ? (
            <ProgressLabel className="text-sm text-secondary">{label}</ProgressLabel>
          ) : (
            <span />
          )}
          {valueLabel === "" ? null : valueLabel ? (
            <span className="font-mono text-xs text-muted tabular-nums" aria-hidden="true">
              {valueLabel}
            </span>
          ) : (
            <ProgressValue className="font-mono text-xs text-muted tabular-nums" />
          )}
        </div>
      ) : null}
      <ProgressTrack className="relative h-1 w-full overflow-hidden rounded-full bg-control">
        <ProgressIndicator
          className={cx(
            "h-full rounded-full transition-all duration-150 data-indeterminate:w-2/5 data-indeterminate:animate-indeterminate motion-reduce:animate-none motion-reduce:transition-none",
            PROGRESS_TONES[tone],
          )}
          {...(percentage !== undefined ? { style: { width: `${percentage}%` } } : null)}
        />
      </ProgressTrack>
    </SdkProgress>
  );
}
