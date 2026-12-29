import type { MouseEvent, ReactNode } from "react";
import { AlertCircleIcon, CheckIcon, CloudIcon } from "../icons.tsx";
import { cx } from "../internal/cx.ts";
import { Badge } from "./badge.tsx";
import type { BadgeTone } from "./badge.tsx";

export interface MediaThumbnailProps {
  readonly media?: ReactNode;
  readonly duration?: string;
  readonly badge?: string;
  readonly badgeTone?: BadgeTone;
  readonly caption?: string;
  readonly subcaption?: string;
  readonly cloud?: boolean;
  readonly cloudLabel?: string;
  readonly selectable?: boolean;
  readonly selected?: boolean;
  readonly highlighted?: boolean;
  readonly dimmed?: boolean;
  readonly disabled?: boolean;
  readonly loading?: boolean;
  readonly error?: string;
  readonly onClick?: (event: MouseEvent<HTMLDivElement>) => void;
  readonly className?: string;
}

export function MediaThumbnail({
  media,
  duration,
  badge,
  badgeTone = "positive",
  caption,
  subcaption,
  cloud = false,
  cloudLabel = "Stored in cloud",
  selectable = false,
  selected = false,
  highlighted = false,
  dimmed = false,
  disabled = false,
  loading = false,
  error,
  onClick,
  className,
}: MediaThumbnailProps) {
  if (loading) {
    return (
      <div className={cx("flex flex-col gap-1 select-none", className)} aria-busy="true">
        <div className="aspect-video w-full animate-pulse rounded-md bg-skeleton motion-reduce:animate-none" />
        {caption !== undefined ? (
          <div className="mt-1 h-3 w-3/4 animate-pulse rounded-sm bg-skeleton motion-reduce:animate-none" />
        ) : null}
      </div>
    );
  }

  return (
    <div
      onClick={disabled ? undefined : onClick}
      className={cx(
        "group flex cursor-pointer flex-col gap-1 rounded-md select-none",
        disabled && "cursor-not-allowed opacity-40",
        className,
      )}
    >
      <div
        className={cx(
          "relative aspect-video w-full overflow-hidden rounded-md border-2 bg-card transition-colors duration-100 motion-reduce:transition-none",
          highlighted
            ? "border-change"
            : selected
              ? "border-primary"
              : disabled
                ? "border-transparent"
                : "border-transparent group-hover:border-border-strong",
        )}
      >
        {error ? (
          <div
            className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-card text-xs text-danger"
            role="alert"
          >
            <AlertCircleIcon size={18} />
            <span>{error}</span>
          </div>
        ) : (
          <div className={cx("absolute inset-0 size-full", dimmed && "opacity-45")}>{media}</div>
        )}

        {selectable ? (
          <span
            className={cx(
              "absolute top-1.5 left-1.5 z-10 inline-flex size-badge-sm items-center justify-center rounded-xs border",
              selected
                ? "border-primary bg-primary text-primary-ink"
                : "border-border-strong bg-overlay text-inverse",
            )}
            aria-hidden="true"
          >
            {selected ? <CheckIcon size={12} strokeWidth={2.5} /> : null}
          </span>
        ) : null}

        {badge ? (
          <span className="absolute top-1.5 right-1.5 z-10">
            <Badge tone={badgeTone}>{badge}</Badge>
          </span>
        ) : null}

        {cloud ? (
          <span
            className="absolute bottom-1.5 left-1.5 z-10 inline-flex h-badge-sm w-badge-sm items-center justify-center rounded-xs bg-overlay text-on-overlay"
            title={cloudLabel}
            aria-label={cloudLabel}
          >
            <CloudIcon size={12} />
          </span>
        ) : null}

        {duration ? (
          <span className="absolute right-1.5 bottom-1.5 z-10">
            <Badge tone="overlay">{duration}</Badge>
          </span>
        ) : null}
      </div>

      {caption ? <div className="truncate text-sm text-ink">{caption}</div> : null}
      {subcaption ? <div className="truncate text-xs text-muted">{subcaption}</div> : null}
    </div>
  );
}
