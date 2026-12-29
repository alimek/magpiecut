import { Button } from "@ui-sdk/react/button";
import { SlidersIcon } from "../icons.tsx";
import { cx } from "../internal/cx.ts";
import { Tooltip } from "./tooltip.tsx";

export interface TimelineMarker {
  readonly label: string;
  readonly onClick: () => void;
}

export interface TimelineMarkers {
  readonly effect?: TimelineMarker;
  /** Sits on the cut at the end of this clip. Include the duration in the label. */
  readonly transition?: TimelineMarker;
}

const marker =
  "pointer-events-auto cursor-pointer rounded-xs text-on-overlay hover:ring-1 hover:ring-focus focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus";

export function TimelineEffect({
  label,
  onClick,
  compact = false,
}: TimelineMarker & { readonly compact?: boolean }) {
  return (
    <Tooltip content={label}>
      <Button
        type="button"
        aria-label={label}
        onClick={onClick}
        className={cx(
          marker,
          "flex h-4.5 items-center bg-overlay text-xs font-medium",
          compact ? "size-4.5 justify-center" : "min-w-0 px-1.5",
        )}
      >
        {compact ? <SlidersIcon size={12} /> : <span className="truncate">{label}</span>}
      </Button>
    </Tooltip>
  );
}

export function TimelineTransition({ label, onClick }: TimelineMarker) {
  return (
    <Tooltip content={label}>
      <Button
        type="button"
        aria-label={label}
        onClick={onClick}
        className={cx(marker, "flex size-4.5 items-center justify-center bg-change")}
      >
        <svg aria-hidden="true" className="size-3 fill-current" viewBox="0 0 12 12">
          <path d="M1 2.5 6 6 1 9.5ZM11 2.5 6 6 11 9.5Z" />
        </svg>
      </Button>
    </Tooltip>
  );
}

/** Siblings of the draggable button so a press never grabs or trims the clip. */
export function TimelineClipMarkers({
  clip,
  left,
  width,
}: {
  readonly clip: TimelineMarkers;
  readonly left: number;
  readonly width: number;
}) {
  const compact = width < 56;
  return (
    <div
      className="pointer-events-none absolute inset-y-1 z-15 focus-within:z-30"
      style={{ left, width }}
    >
      {clip.effect ? (
        <div
          className={cx(
            "absolute top-0.5 flex",
            compact ? "left-1/2 -translate-x-1/2" : "inset-x-1",
          )}
        >
          <TimelineEffect {...clip.effect} compact={compact} />
        </div>
      ) : null}
      {clip.transition ? (
        <div className="absolute top-1/2 left-full -translate-1/2">
          <TimelineTransition {...clip.transition} />
        </div>
      ) : null}
    </div>
  );
}
