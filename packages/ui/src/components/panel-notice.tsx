import type { ReactNode } from "react";
import { cx } from "../internal/cx.ts";

export type PanelNoticeTone = "neutral" | "positive" | "warning";

const NOTICE_TONES: Record<PanelNoticeTone, string> = {
  neutral: "border-border-subtle bg-card text-secondary",
  positive: "border-positive/40 bg-positive-bg text-positive-ink",
  warning: "border-warning/40 bg-warning-bg text-warning-ink",
};

export interface PanelNoticeProps {
  readonly children: ReactNode;
  readonly tone?: PanelNoticeTone;
  readonly action?: ReactNode;
}

/** A short note in a narrow panel. For the whole width of a screen use Banner. */
export function PanelNotice({ children, tone = "neutral", action }: PanelNoticeProps) {
  return (
    <div
      className={cx(
        "flex flex-col items-start gap-2 rounded-md border p-2 text-xs",
        NOTICE_TONES[tone],
      )}
    >
      <p className="m-0">{children}</p>
      {action}
    </div>
  );
}
