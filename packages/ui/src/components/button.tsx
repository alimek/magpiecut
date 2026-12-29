import { Button as SdkButton } from "@ui-sdk/react/button";
import type { MouseEvent, ReactNode } from "react";
import { LoaderIcon } from "../icons.tsx";
import { cx } from "../internal/cx.ts";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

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
  "aria-label": ariaLabel,
  onClick,
}: ButtonProps) {
  return (
    <SdkButton
      type={type}
      disabled={disabled || loading}
      {...(loading ? { "aria-busy": true } : null)}
      {...(pendingAnnouncement !== undefined ? { pendingAnnouncement } : null)}
      {...(ariaLabel !== undefined ? { "aria-label": ariaLabel } : null)}
      {...(pressed !== undefined ? { "aria-pressed": pressed } : null)}
      {...(onClick !== undefined ? { onClick } : null)}
      data-variant={variant}
      data-size={size}
      {...(loading ? { "data-loading": "true" } : null)}
      {...(pressed ? { "data-pressed": "" } : null)}
      className={cx("mc-button", className)}
    >
      {loading ? <LoaderIcon size={14} className="mc-spinner" /> : leadingIcon}
      <span>{children}</span>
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
}: IconButtonProps) {
  return (
    <SdkButton
      type={type}
      disabled={disabled || loading}
      {...(loading ? { "aria-busy": true } : null)}
      aria-label={label}
      title={label}
      {...(pressed !== undefined ? { "aria-pressed": pressed } : null)}
      {...(onClick !== undefined ? { onClick } : null)}
      data-variant={variant}
      data-size={size}
      data-shape={shape}
      {...(loading ? { "data-loading": "true" } : null)}
      {...(pressed ? { "data-pressed": "" } : null)}
      className={cx("mc-button", "mc-icon-button", className)}
    >
      {loading ? <LoaderIcon size={15} className="mc-spinner" /> : icon}
    </SdkButton>
  );
}
