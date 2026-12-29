import { Field, FieldDescription, FieldError, FieldLabel } from "@ui-sdk/react/field";
import { Input, InputClear, InputGroup } from "@ui-sdk/react/input";
import type { ReactNode } from "react";
import { CloseIcon, LoaderIcon } from "../icons.tsx";
import { cx } from "../internal/cx.ts";

export interface TextFieldProps {
  readonly label?: string;
  readonly ariaLabel?: string;
  readonly description?: string;
  readonly error?: string;
  readonly placeholder?: string;
  readonly value?: string;
  readonly defaultValue?: string;
  readonly onValueChange?: (value: string) => void;
  readonly onBlur?: () => void;
  readonly type?: "text" | "search" | "email" | "url" | "password";
  readonly inputRef?: React.Ref<HTMLInputElement>;
  readonly trailingAction?: ReactNode;
  readonly leadingIcon?: ReactNode;
  readonly clearable?: boolean;
  readonly clearLabel?: string;
  readonly disabled?: boolean;
  readonly loading?: boolean;
  readonly readOnly?: boolean;
  readonly name?: string;
  readonly size?: "sm" | "md";
  readonly className?: string;
}

export function TextField({
  label,
  ariaLabel,
  description,
  error,
  placeholder,
  value,
  defaultValue,
  onValueChange,
  onBlur,
  type = "text",
  inputRef,
  trailingAction,
  leadingIcon,
  clearable = false,
  clearLabel = "Clear",
  disabled = false,
  loading = false,
  readOnly = false,
  name,
  size = "md",
  className,
}: TextFieldProps) {
  return (
    <Field
      {...(name !== undefined ? { name } : null)}
      invalid={Boolean(error)}
      disabled={disabled}
      className={cx("flex min-w-0 flex-col gap-1", className)}
    >
      {label ? (
        <FieldLabel className="text-sm font-medium text-secondary">{label}</FieldLabel>
      ) : null}
      <InputGroup
        className={cx(
          "flex min-w-0 items-center gap-2 rounded-md border bg-input text-ink transition-colors duration-100 focus-within:border-focus focus-within:outline-2 focus-within:outline-border-subtle motion-reduce:transition-none",
          size === "sm" ? "h-control-sm px-2.5" : "h-input px-3",
          error ? "border-danger" : "border-border hover:not-data-disabled:border-border-strong",
          disabled && "cursor-not-allowed opacity-45",
        )}
        {...(disabled ? { "data-disabled": "" } : null)}
      >
        {leadingIcon ? (
          <span className="inline-flex shrink-0 text-muted">{leadingIcon}</span>
        ) : null}
        <Input
          ref={inputRef}
          {...(type === "password" ? { autoComplete: "off", spellCheck: false } : null)}
          type={type}
          className={cx(
            "h-full min-w-0 flex-1 border-0 bg-transparent font-sans text-ink outline-none placeholder:text-muted",
            size === "sm" ? "text-sm" : "text-md",
          )}
          disabled={disabled}
          readOnly={readOnly}
          {...(placeholder !== undefined ? { placeholder } : null)}
          {...(ariaLabel !== undefined ? { "aria-label": ariaLabel } : null)}
          {...(value !== undefined ? { value } : null)}
          {...(defaultValue !== undefined ? { defaultValue } : null)}
          {...(onBlur !== undefined ? { onBlur } : null)}
          {...(onValueChange !== undefined
            ? { onValueChange: (next) => onValueChange(next) }
            : null)}
        />
        {loading ? (
          <span className="inline-flex shrink-0 text-muted" aria-hidden="true">
            <LoaderIcon size={14} className="animate-spin motion-reduce:animate-none" />
          </span>
        ) : null}
        {trailingAction}
        {clearable && !disabled && !loading ? (
          <InputClear
            aria-label={clearLabel}
            className="inline-flex size-badge-sm cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 text-muted hover:bg-control hover:text-ink focus-visible:outline-2 focus-visible:outline-focus"
          >
            <CloseIcon size={13} />
          </InputClear>
        ) : null}
      </InputGroup>
      {error ? (
        <FieldError className="text-xs text-danger">{error}</FieldError>
      ) : description ? (
        <FieldDescription className="text-xs text-muted">{description}</FieldDescription>
      ) : null}
    </Field>
  );
}
