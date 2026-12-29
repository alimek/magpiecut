import { Field, FieldDescription, FieldError, FieldLabel } from "@ui-sdk/react/field";
import { Input, InputClear, InputGroup } from "@ui-sdk/react/input";
import { Textarea } from "@ui-sdk/react/textarea";
import { useState } from "react";
import type { FormEvent, KeyboardEvent, ReactNode } from "react";
import { ArrowUpIcon, CloseIcon, LoaderIcon } from "../icons.tsx";
import { cx } from "../internal/cx.ts";
import { IconButton } from "./button.tsx";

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

export interface PromptFieldProps {
  readonly inputRef?: React.Ref<HTMLTextAreaElement>;
  readonly sendDisabled?: boolean;
  readonly label?: string;
  readonly ariaLabel?: string;
  readonly placeholder?: string;
  readonly sendLabel?: string;
  readonly value?: string;
  readonly defaultValue?: string;
  readonly onValueChange?: (value: string) => void;
  readonly onSubmit?: (value: string) => void;
  readonly disabled?: boolean;
  readonly loading?: boolean;
  readonly error?: string;
  readonly description?: string;
  readonly rows?: number;
  readonly className?: string;
}

export function PromptField({
  inputRef,
  sendDisabled = false,
  label,
  ariaLabel = "Prompt",
  placeholder,
  sendLabel = "Send",
  value,
  defaultValue = "",
  onValueChange,
  onSubmit,
  disabled = false,
  loading = false,
  error,
  description,
  rows = 2,
  className,
}: PromptFieldProps) {
  const [uncontrolledValue, setUncontrolledValue] = useState(defaultValue);
  const currentValue = value ?? uncontrolledValue;

  const handleValueChange = (next: string) => {
    if (value === undefined) {
      setUncontrolledValue(next);
    }
    onValueChange?.(next);
  };

  const submitCurrent = () => {
    if (disabled || loading || sendDisabled) {
      return;
    }
    const trimmed = currentValue.trim();
    if (trimmed.length === 0) {
      return;
    }
    onSubmit?.(trimmed);
    if (value === undefined) {
      setUncontrolledValue("");
      onValueChange?.("");
    }
  };

  const handleFormSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    submitCurrent();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submitCurrent();
    }
  };

  const isEmpty = currentValue.trim().length === 0;

  return (
    <form className={cx("flex flex-col gap-1", className)} onSubmit={handleFormSubmit}>
      <Field invalid={Boolean(error)} disabled={disabled} className="flex min-w-0 flex-col gap-1">
        {label ? (
          <FieldLabel className="text-sm font-medium text-secondary">{label}</FieldLabel>
        ) : null}
        <div
          className={cx(
            "flex items-end gap-2 rounded-lg border bg-card p-3 transition-colors duration-100 focus-within:border-focus motion-reduce:transition-none",
            error ? "border-danger" : "border-border hover:border-border-strong",
            disabled && "opacity-45",
          )}
        >
          <Textarea
            ref={inputRef}
            name="prompt"
            rows={rows}
            autoResize
            disabled={disabled}
            aria-label={label ? undefined : ariaLabel}
            {...(placeholder !== undefined ? { placeholder } : null)}
            value={currentValue}
            onValueChange={handleValueChange}
            onKeyDown={handleKeyDown}
            className="max-h-prompt-max min-h-control-lg min-w-0 flex-1 resize-none border-0 bg-transparent p-0 font-sans text-md text-ink outline-none placeholder:text-muted"
          />
          <IconButton
            type="submit"
            variant="primary"
            size="sm"
            shape="circle"
            label={sendLabel}
            loading={loading}
            disabled={disabled || sendDisabled || isEmpty}
            icon={<ArrowUpIcon size={15} />}
            className="shrink-0"
          />
        </div>
        {error ? (
          <FieldError className="text-xs text-danger">{error}</FieldError>
        ) : description ? (
          <FieldDescription className="text-xs text-muted">{description}</FieldDescription>
        ) : null}
      </Field>
    </form>
  );
}
