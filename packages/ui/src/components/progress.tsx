import {
  Progress as SdkProgress,
  ProgressIndicator,
  ProgressLabel,
  ProgressTrack,
  ProgressValue,
} from "@ui-sdk/react/progress";
import { cx } from "../internal/cx.ts";

export type ProgressTone = "positive" | "accent" | "neutral";

export interface ProgressProps {
  /** Number between 0 and max, or null for indeterminate loading state. */
  readonly value: number | null;
  readonly max?: number;
  readonly label?: string;
  readonly ariaLabel?: string;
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
      {...(ariaLabel !== undefined && !label ? { "aria-label": ariaLabel } : {})}
      data-tone={tone}
      className={cx("mc-progress", className)}
    >
      {label || valueLabel ? (
        <div className="mc-progress-header">
          {label ? <ProgressLabel className="mc-progress-label">{label}</ProgressLabel> : <span />}
          {valueLabel ? (
            <span className="mc-progress-value" aria-hidden="true">
              {valueLabel}
            </span>
          ) : (
            <ProgressValue className="mc-progress-value" />
          )}
        </div>
      ) : null}
      <ProgressTrack className="mc-progress-track">
        <ProgressIndicator
          className="mc-progress-indicator"
          {...(percentage !== undefined ? { style: { width: `${percentage}%` } } : null)}
        />
      </ProgressTrack>
    </SdkProgress>
  );
}
