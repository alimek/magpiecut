import { Button as SdkButton } from "@ui-sdk/react/button";
import type { MouseEvent, ReactNode } from "react";
import { LoaderIcon } from "../icons.tsx";
import { cx } from "../internal/cx.ts";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

const BUTTON_BASE =
  "inline-flex cursor-pointer items-center justify-center gap-2 border font-sans leading-none font-medium whitespace-nowrap transition-colors duration-100 select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-40 data-disabled:cursor-not-allowed data-disabled:opacity-40 data-loading:cursor-progress data-pending:cursor-progress motion-reduce:transition-none";

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary:
    "border-transparent bg-primary text-primary-ink hover:not-disabled:bg-primary-hover active:not-disabled:bg-primary-pressed data-pressed:bg-primary-pressed",
  secondary:
    "border-border bg-control text-ink hover:not-disabled:border-border-strong hover:not-disabled:bg-control-hover active:not-disabled:bg-control-pressed data-pressed:bg-control-pressed",
  ghost:
    "border-transparent bg-transparent text-secondary hover:not-disabled:bg-control hover:not-disabled:text-ink active:not-disabled:bg-control-pressed active:not-disabled:text-ink data-pressed:bg-control-pressed data-pressed:text-ink",
  danger:
    "border-danger bg-danger-bg text-danger-ink hover:not-disabled:bg-danger hover:not-disabled:text-inverse",
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: "h-control-sm px-3 text-sm",
  md: "h-control-md px-4 text-md",
  lg: "h-control-lg px-5 text-base",
};

const ICON_BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: "size-control-sm p-0",
  md: "size-control-md p-0",
  lg: "size-control-lg p-0",
};

export interface ButtonProps {
  readonly children: ReactNode;
  readonly variant?: ButtonVariant;
  readonly size?: ButtonSize;
  readonly type?: "button" | "submit" | "reset";
  readonly disabled?: boolean;
  readonly loading?: boolean;
  readonly pressed?: boolean;
  readonly leadingIcon?: ReactNode;
  readonly trailingIcon?: ReactNode;
  readonly pendingAnnouncement?: string;
  readonly className?: string;
  readonly title?: string;
  readonly "aria-label"?: string;
  readonly onClick?: (event: MouseEvent<HTMLElement>) => void | Promise<void>;
}

export function Button({
  children,
  variant = "secondary",
  size = "md",
  type = "button",
  disabled = false,
  loading = false,
  pressed,
  leadingIcon,
  trailingIcon,
  pendingAnnouncement,
  className,
  title,
  "aria-label": ariaLabel,
  onClick,
  ...triggerProps
}: ButtonProps) {
  return (
    <SdkButton
      // A menu passes its anchor, state and labels to the button that opens it.
      {...triggerProps}
      type={type}
      disabled={disabled || loading}
      {...(loading ? { "aria-busy": true, "data-loading": "" } : null)}
      {...(pendingAnnouncement !== undefined ? { pendingAnnouncement } : null)}
      {...(ariaLabel !== undefined ? { "aria-label": ariaLabel } : null)}
      {...(title !== undefined ? { title } : null)}
      {...(pressed !== undefined ? { "aria-pressed": pressed } : null)}
      {...(pressed ? { "data-pressed": "" } : null)}
      {...(onClick !== undefined ? { onClick } : null)}
      className={cx(
        BUTTON_BASE,
        "rounded-md",
        BUTTON_VARIANTS[variant],
        BUTTON_SIZES[size],
        className,
      )}
    >
      {loading ? (
        <LoaderIcon size={14} className="animate-spin motion-reduce:animate-none" />
      ) : (
        leadingIcon
      )}
      <span className="min-w-0">{children}</span>
      {!loading ? trailingIcon : null}
    </SdkButton>
  );
}

export interface IconButtonProps {
  readonly icon: ReactNode;
  readonly label: string;
  readonly variant?: Exclude<ButtonVariant, "danger">;
  readonly size?: ButtonSize;
  readonly shape?: "rounded" | "circle";
  readonly type?: "button" | "submit" | "reset";
  readonly disabled?: boolean;
  readonly loading?: boolean;
  readonly pressed?: boolean;
  readonly className?: string;
  readonly onClick?: (event: MouseEvent<HTMLElement>) => void | Promise<void>;
}

export function IconButton({
  icon,
  label,
  variant = "ghost",
  size = "md",
  shape = "rounded",
  type = "button",
  disabled = false,
  loading = false,
  pressed,
  className,
  onClick,
  ...triggerProps
}: IconButtonProps) {
  return (
    <SdkButton
      {...triggerProps}
      type={type}
      disabled={disabled || loading}
      {...(loading ? { "aria-busy": true, "data-loading": "" } : null)}
      aria-label={label}
      title={label}
      {...(pressed !== undefined ? { "aria-pressed": pressed } : null)}
      {...(pressed ? { "data-pressed": "" } : null)}
      {...(onClick !== undefined ? { onClick } : null)}
      className={cx(
        BUTTON_BASE,
        BUTTON_VARIANTS[variant],
        ICON_BUTTON_SIZES[size],
        shape === "circle" ? "rounded-full" : "rounded-md",
        className,
      )}
    >
      {loading ? (
        <LoaderIcon size={15} className="shrink-0 animate-spin motion-reduce:animate-none" />
      ) : (
        <span className="inline-flex shrink-0 items-center justify-center">{icon}</span>
      )}
    </SdkButton>
  );
}
