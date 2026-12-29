import type { KeyboardEvent, ReactNode } from "react";
import { cx } from "../internal/cx.ts";
import type { CheckedState } from "../rules/selection.ts";
import { Checkbox } from "./checkbox.tsx";

export interface SidebarRowProps {
  readonly title: string;
  readonly subtitle?: string;
  readonly meta?: string;
  readonly metaChanged?: boolean;
  readonly thumbnail?: ReactNode;
  readonly checked?: CheckedState;
  readonly onCheckedChange?: (checked: boolean) => void;
  readonly checkboxLabel?: string;
  readonly selected?: boolean;
  readonly disabled?: boolean;
  readonly loading?: boolean;
  readonly onClick?: () => void;
  readonly className?: string;
}

const ROW_BASE =
  "flex w-full items-center gap-3 rounded-md border p-2 text-left text-ink transition-colors duration-100 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus motion-reduce:transition-none";

export function SidebarRow({
  title,
  subtitle,
  meta,
  metaChanged = false,
  thumbnail,
  checked,
  onCheckedChange,
  checkboxLabel,
  selected = false,
  disabled = false,
  loading = false,
  onClick,
  className,
}: SidebarRowProps) {
  if (loading) {
    return (
      <div
        className={cx("flex w-full items-center gap-3 rounded-md p-2", className)}
        aria-busy="true"
      >
        <div className="h-thumb-sm-h w-thumb-sm-w shrink-0 animate-pulse rounded-xs bg-skeleton motion-reduce:animate-none" />
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="h-3 w-2/3 animate-pulse rounded-sm bg-skeleton motion-reduce:animate-none" />
          <div className="h-2.5 w-2/5 animate-pulse rounded-sm bg-skeleton motion-reduce:animate-none" />
        </div>
      </div>
    );
  }

  const stateClasses = cx(
    ROW_BASE,
    selected ? "border-border-subtle bg-control" : "border-transparent bg-transparent",
    !selected && !disabled && "hover:bg-card",
    disabled ? "cursor-not-allowed opacity-40" : "cursor-pointer",
    className,
  );

  const body = (
    <>
      {thumbnail ? (
        <div className="h-thumb-sm-h w-thumb-sm-w shrink-0 overflow-hidden rounded-xs bg-control">
          {thumbnail}
        </div>
      ) : null}
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex items-baseline justify-between gap-2">
          <span title={title} className="truncate text-md font-medium text-ink">
            {title}
          </span>
          {meta ? (
            <span
              className={cx(
                "shrink-0 font-mono text-xs tabular-nums",
                metaChanged ? "text-change-text" : "text-muted",
              )}
            >
              {meta}
            </span>
          ) : null}
        </div>
        {subtitle ? <span className="truncate text-xs text-secondary">{subtitle}</span> : null}
      </div>
    </>
  );

  if (checked !== undefined) {
    const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
      if (disabled) {
        return;
      }
      if ((event.key === "Enter" || event.key === " ") && event.target === event.currentTarget) {
        event.preventDefault();
        onClick?.();
      }
    };

    return (
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-pressed={selected}
        aria-disabled={disabled || undefined}
        onClick={disabled ? undefined : onClick}
        onKeyDown={handleKeyDown}
        className={stateClasses}
      >
        <span onClick={(event) => event.stopPropagation()}>
          <Checkbox
            checked={checked}
            disabled={disabled}
            ariaLabel={checkboxLabel ?? title}
            {...(onCheckedChange !== undefined ? { onCheckedChange } : null)}
          />
        </span>
        {body}
      </div>
    );
  }

  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={selected}
      onClick={disabled ? undefined : onClick}
      className={stateClasses}
    >
      {body}
    </button>
  );
}
