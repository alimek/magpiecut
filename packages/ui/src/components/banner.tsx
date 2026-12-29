import type { ReactNode } from "react";
import {
  AlertCircleIcon,
  AlertTriangleIcon,
  CheckIcon,
  InfoIcon,
  SparklesIcon,
} from "../icons.tsx";
import { cx } from "../internal/cx.ts";

export type BannerTone = "neutral" | "positive" | "warning" | "danger" | "accent";

const BANNER_TONES: Record<BannerTone, string> = {
  neutral: "border-border bg-card text-ink",
  positive: "border-positive/40 bg-positive-bg text-positive-ink",
  warning: "border-warning/40 bg-warning-bg text-warning-ink",
  danger: "border-danger/40 bg-danger-bg text-danger-ink",
  accent: "border-change-ring bg-change-soft text-ink",
};

const ICON_TONES: Record<BannerTone, string> = {
  neutral: "text-secondary",
  positive: "text-positive",
  warning: "text-warning",
  danger: "text-danger",
  accent: "text-change-text",
};

export function renderToneIcon(tone: BannerTone) {
  switch (tone) {
    case "positive":
      return <CheckIcon size={16} />;
    case "warning":
      return <AlertTriangleIcon size={16} />;
    case "danger":
      return <AlertCircleIcon size={16} />;
    case "accent":
      return <SparklesIcon size={16} />;
    case "neutral":
      return <InfoIcon size={16} />;
  }
}

export interface BannerProps {
  readonly title: string;
  readonly description?: string;
  readonly tone?: BannerTone;
  readonly action?: ReactNode;
  readonly className?: string;
}

export function Banner({ title, description, tone = "neutral", action, className }: BannerProps) {
  const role = tone === "danger" || tone === "warning" ? "alert" : "status";

  return (
    <div
      role={role}
      className={cx(
        "flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3",
        BANNER_TONES[tone],
        className,
      )}
    >
      <div className="flex min-w-0 flex-1 items-start gap-2.5">
        <span className={cx("mt-0.5 shrink-0", ICON_TONES[tone])} aria-hidden="true">
          {renderToneIcon(tone)}
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="m-0 text-md font-medium text-ink">{title}</p>
          {description ? <p className="m-0 text-sm text-secondary">{description}</p> : null}
        </div>
      </div>
      {action ? <div className="flex shrink-0 items-center gap-2">{action}</div> : null}
    </div>
  );
}
