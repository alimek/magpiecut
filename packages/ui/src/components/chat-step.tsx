import type { ReactNode } from "react";
import { AlertCircleIcon, CheckIcon, LoaderIcon, StopIcon } from "../icons.tsx";
import { cx } from "../internal/cx.ts";

const icons = {
  done: CheckIcon,
  running: LoaderIcon,
  failed: AlertCircleIcon,
  stopped: StopIcon,
};

export interface ChatStepProps {
  readonly status: keyof typeof icons;
  /** Localized equivalent of the status icon. */
  readonly statusLabel: string;
  readonly label: string;
  readonly detail?: string;
  readonly children?: ReactNode;
}

export function ChatStep({ status, statusLabel, label, detail, children }: ChatStepProps) {
  const Icon = icons[status];
  return (
    <li className="flex flex-col gap-2">
      <div aria-atomic="true" className="flex items-start gap-2">
        <Icon
          size={14}
          className={cx(
            "mt-0.5 shrink-0",
            status === "running"
              ? "animate-spin text-ink motion-reduce:animate-none"
              : status === "failed"
                ? "text-danger"
                : "text-muted",
          )}
        />
        <div className="flex min-w-0 flex-col gap-0.5 wrap-anywhere">
          <span
            className={cx(
              "text-sm",
              status === "running"
                ? "text-ink"
                : status === "failed"
                  ? "text-danger"
                  : "text-secondary",
            )}
          >
            <span className="sr-only">{statusLabel} </span>
            {label}
          </span>
          {detail ? <span className="text-xs text-muted">{detail}</span> : null}
        </div>
      </div>
      {children}
    </li>
  );
}

/** Keep stable keys on steps so only a new or changed step is announced. */
export function ChatSteps({ children }: { readonly children: ReactNode }) {
  return (
    <ol
      aria-live="polite"
      aria-atomic="false"
      aria-relevant="additions text"
      className="m-0 flex list-none flex-col gap-2.5 p-0"
    >
      {children}
    </ol>
  );
}
