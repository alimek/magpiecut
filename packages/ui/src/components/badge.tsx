import type { ReactNode } from "react";
import { cx } from "../internal/cx.ts";

export type BadgeTone = "neutral" | "positive" | "accent" | "warning" | "danger" | "overlay";

const BADGE_TONES: Record<BadgeTone, string> = {
  neutral: "bg-control text-secondary",
  positive: "bg-positive-bg text-positive-ink",
  accent: "bg-change-soft text-change-text",
  warning: "bg-warning-bg text-warning-ink",
  danger: "bg-danger-bg text-danger-ink",
  overlay: "bg-overlay text-on-overlay",
};

const BADGE_SIZES = {
  sm: "h-badge-sm px-1.5 text-xs",
  md: "h-badge-md px-2 text-sm",
} as const;

export interface BadgeProps {
  readonly children: ReactNode;
  readonly tone?: BadgeTone;
  readonly size?: "sm" | "md";
  readonly className?: string;
}

export function Badge({ children, tone = "neutral", size = "sm", className }: BadgeProps) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1 rounded-xs leading-none font-medium whitespace-nowrap tabular-nums",
        BADGE_TONES[tone],
        BADGE_SIZES[size],
        className,
      )}
    >
      {children}
    </span>
  );
}
