import type { ReactNode } from "react";
import { cx } from "../internal/cx.ts";
import { SegmentedControl } from "./segmented-control.tsx";
import type { SegmentedControlProps } from "./segmented-control.tsx";

export interface ConnectionCardProps {
  readonly title: string;
  readonly hint: string;
  readonly mode?: SegmentedControlProps;
  readonly children: ReactNode;
  readonly status: string;
  readonly tone?: "positive" | "warning" | "danger" | "neutral";
  readonly action: ReactNode;
}

export function ConnectionCard({
  title,
  hint,
  mode,
  children,
  status,
  tone = "neutral",
  action,
}: ConnectionCardProps) {
  return (
    <section className="flex min-w-0 flex-col gap-4 rounded-lg border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h4 className="m-0 text-md font-medium text-ink">{title}</h4>
          <p className="mt-0.5 mb-0 text-xs text-muted">{hint}</p>
        </div>
        {mode ? <SegmentedControl {...mode} /> : null}
      </div>
      <div className="grid grid-cols-2 gap-x-3 gap-y-4">{children}</div>
      <div className="flex items-center justify-between gap-3">
        <div
          role="status"
          className="flex min-w-0 items-start gap-2 text-xs wrap-anywhere text-secondary"
        >
          {status && tone !== "neutral" ? (
            <span
              aria-hidden="true"
              className={cx(
                "mt-1 size-2 shrink-0 rounded-full",
                tone === "positive"
                  ? "bg-positive"
                  : tone === "danger"
                    ? "bg-danger"
                    : "bg-warning",
              )}
            />
          ) : null}
          {status}
        </div>
        {action}
      </div>
    </section>
  );
}
