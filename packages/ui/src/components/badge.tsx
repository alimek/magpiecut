import type { ReactNode } from "react";
import { cx } from "../internal/cx.ts";

export type BadgeTone = "neutral" | "positive" | "accent" | "warning" | "danger" | "overlay";

export interface BadgeProps {
  readonly children: ReactNode;
  readonly tone?: BadgeTone;
  readonly size?: "sm" | "md";
  readonly className?: string;
}

export function Badge({ children, tone = "neutral", size = "sm", className }: BadgeProps) {
  return (
    <span data-tone={tone} data-size={size} className={cx("mc-badge", className)}>
      {children}
    </span>
  );
}
