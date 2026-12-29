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
      <div className={cx("mc-sidebar-row", className)} aria-busy="true">
        <div className="mc-sidebar-thumb mc-skeleton" />
        <div className="mc-sidebar-main">
          <div className="mc-skeleton" style={{ height: 12, width: "68%" }} />
          <div className="mc-skeleton" style={{ height: 10, width: "44%", marginTop: 4 }} />
        </div>
      </div>
    );
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (disabled) {
      return;
    }
    if ((event.key === "Enter" || event.key === " ") && event.target === event.currentTarget) {
      event.preventDefault();
      onClick?.();
    }
  };

  if (checked !== undefined) {
    return (
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-pressed={selected}
        aria-disabled={disabled || undefined}
        data-selected={selected ? "true" : undefined}
        data-disabled={disabled ? "true" : undefined}
        onClick={disabled ? undefined : onClick}
        onKeyDown={handleKeyDown}
        className={cx("mc-sidebar-row", className)}
      >
        <span onClick={(event) => event.stopPropagation()}>
          <Checkbox
            checked={checked}
            disabled={disabled}
            ariaLabel={checkboxLabel ?? title}
            {...(onCheckedChange !== undefined ? { onCheckedChange } : {})}
          />
        </span>
        {thumbnail ? <div className="mc-sidebar-thumb">{thumbnail}</div> : null}
        <div className="mc-sidebar-main">
          <div className="mc-sidebar-top">
            <span className="mc-sidebar-title">{title}</span>
            {meta ? (
              <span className="mc-sidebar-meta" data-changed={metaChanged ? "true" : undefined}>
                {meta}
              </span>
            ) : null}
          </div>
          {subtitle ? <span className="mc-sidebar-subtitle">{subtitle}</span> : null}
        </div>
      </div>
    );
  }

  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={selected}
      data-selected={selected ? "true" : undefined}
      data-disabled={disabled ? "true" : undefined}
      onClick={disabled ? undefined : onClick}
      className={cx("mc-sidebar-row", className)}
    >
      {thumbnail ? <div className="mc-sidebar-thumb">{thumbnail}</div> : null}
      <div className="mc-sidebar-main">
        <div className="mc-sidebar-top">
          <span className="mc-sidebar-title">{title}</span>
          {meta ? (
            <span className="mc-sidebar-meta" data-changed={metaChanged ? "true" : undefined}>
              {meta}
            </span>
          ) : null}
        </div>
        {subtitle ? <span className="mc-sidebar-subtitle">{subtitle}</span> : null}
      </div>
    </button>
  );
}
