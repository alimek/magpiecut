import type { ReactNode } from "react";
import { ExternalLinkIcon } from "../icons.tsx";
import { cx } from "../internal/cx.ts";
import { Button } from "./button.tsx";

export interface ToolGuideRowProps {
  readonly name: string;
  readonly description: string;
  readonly actionLabel: string;
  readonly onAction: () => void;
  /** The action stays in the app instead of opening a web page. */
  readonly inApp?: boolean;
  readonly className?: string;
}

export function ToolGuideRow({
  name,
  description,
  actionLabel,
  onAction,
  inApp = false,
  className,
}: ToolGuideRowProps) {
  return (
    <div
      role="listitem"
      className={cx("flex flex-wrap items-center justify-between gap-3 px-4 py-3", className)}
    >
      <div className="min-w-0 flex-1">
        <div className="text-md font-medium text-ink">{name}</div>
        <div className="mt-0.5 text-xs text-secondary">{description}</div>
      </div>
      <Button
        size="sm"
        variant="secondary"
        trailingIcon={inApp ? undefined : <ExternalLinkIcon size={13} />}
        aria-label={`${actionLabel}: ${name}`}
        onClick={onAction}
        className="shrink-0"
      >
        {actionLabel}
      </Button>
    </div>
  );
}

export interface ToolGuideCardProps {
  readonly title: string;
  readonly description?: string;
  readonly footerNote?: string;
  readonly children: ReactNode;
  readonly className?: string;
}

export function ToolGuideCard({
  title,
  description,
  footerNote,
  children,
  className,
}: ToolGuideCardProps) {
  return (
    <section
      aria-label={title}
      className={cx("overflow-hidden rounded-xl border border-border bg-card text-ink", className)}
    >
      <div className="border-b border-border-subtle px-4 py-3.5">
        <h2 className="m-0 text-base font-semibold text-ink">{title}</h2>
        {description ? <p className="mt-1 mb-0 text-sm text-secondary">{description}</p> : null}
      </div>
      <div role="list" className="divide-y divide-border-subtle">
        {children}
      </div>
      {footerNote ? (
        <p className="m-0 border-t border-border-subtle px-4 py-2.5 text-xs text-muted">
          {footerNote}
        </p>
      ) : null}
    </section>
  );
}
