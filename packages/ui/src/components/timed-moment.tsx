import { Button } from "@ui-sdk/react/button";
import { cx } from "../internal/cx.ts";

export type MomentTone = "positive" | "normal" | "muted";

export interface TimedMomentProps {
  readonly time: string;
  readonly label: string;
  readonly meta: string;
  readonly tone: MomentTone;
  readonly onClick: () => void;
  readonly disabled?: boolean;
  readonly current?: boolean;
}

export function TimedMoment({
  time,
  label,
  meta,
  tone,
  onClick,
  disabled = false,
  current = false,
}: TimedMomentProps) {
  return (
    <Button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-current={current || undefined}
      className={cx(
        "flex w-full cursor-pointer items-start gap-2 rounded-sm px-2.5 py-2 text-left text-xs wrap-anywhere text-secondary hover:not-disabled:bg-control-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus disabled:cursor-default",
        tone === "positive" && "bg-control",
      )}
    >
      <span className="w-19.5 shrink-0 font-mono tabular-nums">{time}</span>
      <span
        className={cx(
          "min-w-0 flex-1 text-sm leading-tight",
          tone === "muted" ? "text-muted" : "text-ink",
        )}
      >
        {label}
      </span>
      <span className={cx("max-w-1/4 font-medium", tone === "positive" && "text-positive")}>
        {meta}
      </span>
    </Button>
  );
}

export interface MomentSegment {
  readonly duration: number;
  readonly tone: MomentTone;
}

/** A proportional overview. The caller supplies the text equivalent of the strip. */
export function MomentStrip({
  segments,
  ariaLabel,
}: {
  readonly segments: ReadonlyArray<MomentSegment>;
  readonly ariaLabel: string;
}) {
  return (
    <div role="img" aria-label={ariaLabel} className="flex h-2 gap-0.5 overflow-hidden">
      {segments.map(({ duration, tone }, index) => (
        <span
          key={index}
          style={{ flexGrow: duration }}
          className={cx(
            "rounded-xs",
            tone === "positive"
              ? "bg-positive"
              : tone === "muted"
                ? "bg-control"
                : "bg-control-hover",
          )}
        />
      ))}
    </div>
  );
}
