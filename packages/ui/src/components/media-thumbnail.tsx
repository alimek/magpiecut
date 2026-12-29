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
      <div className={cx("mc-thumb", className)} aria-busy="true">
        <div className="mc-thumb-frame mc-skeleton" />
        {caption !== undefined ? (
          <div className="mc-skeleton" style={{ height: 12, width: "76%", marginTop: 4 }} />
        ) : null}
      </div>
    );
  }

  return (
    <div
      data-selected={selected ? "true" : undefined}
      data-highlighted={highlighted ? "true" : undefined}
      data-dimmed={dimmed ? "true" : undefined}
      data-disabled={disabled ? "true" : undefined}
      onClick={disabled ? undefined : onClick}
      className={cx("mc-thumb", className)}
    >
      <div className="mc-thumb-frame">
        {error ? (
          <div className="mc-thumb-error" role="alert">
            <AlertCircleIcon size={18} />
            <span>{error}</span>
          </div>
        ) : (
          <div className="mc-thumb-media">{media}</div>
        )}

        {selectable ? (
          <span
            className="mc-thumb-top-left mc-thumb-check-pill"
            data-checked={selected ? "true" : undefined}
            aria-hidden="true"
          >
            {selected ? <CheckIcon size={12} strokeWidth={2.5} /> : null}
          </span>
        ) : null}

        {badge ? (
          <span className="mc-thumb-top-right">
            <Badge tone={badgeTone}>{badge}</Badge>
          </span>
        ) : null}

        {cloud ? (
          <span className="mc-thumb-bottom-left" title={cloudLabel} aria-label={cloudLabel}>
            <CloudIcon size={12} />
          </span>
        ) : null}

        {duration ? (
          <span className="mc-thumb-bottom-right">
            <Badge tone="overlay">{duration}</Badge>
          </span>
        ) : null}
      </div>

      {caption ? <div className="mc-thumb-caption">{caption}</div> : null}
      {subcaption ? <div className="mc-thumb-subcaption">{subcaption}</div> : null}
    </div>
  );
}
