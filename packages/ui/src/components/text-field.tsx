import { Field, FieldDescription, FieldError, FieldLabel } from "@ui-sdk/react/field";
import { Input, InputClear, InputGroup } from "@ui-sdk/react/input";
import { Textarea } from "@ui-sdk/react/textarea";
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
  readonly type?: "text" | "search" | "email" | "url";
  readonly leadingIcon?: ReactNode;
  readonly clearable?: boolean;
  readonly clearLabel?: string;
  readonly disabled?: boolean;
  readonly loading?: boolean;
  readonly readOnly?: boolean;
  readonly name?: string;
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
  type = "text",
  leadingIcon,
  clearable = false,
  clearLabel = "Clear",
  disabled = false,
  loading = false,
  readOnly = false,
  name,
  className,
}: TextFieldProps) {
  return (
    <Field
      {...(name !== undefined ? { name } : {})}
      invalid={Boolean(error)}
      disabled={disabled}
      className={cx("mc-field", className)}
    >
      {label ? <FieldLabel className="mc-field-label">{label}</FieldLabel> : null}
      <InputGroup
        className="mc-input-group"
        data-error={error ? "true" : undefined}
        data-disabled={disabled ? "true" : undefined}
      >
        {leadingIcon ? <span className="mc-input-icon">{leadingIcon}</span> : null}
        <Input
          type={type}
          className="mc-input"
          disabled={disabled}
          readOnly={readOnly}
          {...(placeholder !== undefined ? { placeholder } : {})}
          {...(ariaLabel !== undefined ? { "aria-label": ariaLabel } : {})}
          {...(value !== undefined ? { value } : {})}
          {...(defaultValue !== undefined ? { defaultValue } : {})}
          {...(onValueChange !== undefined ? { onValueChange: (next) => onValueChange(next) } : {})}
        />
        {loading ? (
          <span className="mc-input-icon" aria-hidden="true">
            <LoaderIcon size={14} className="mc-spinner" />
          </span>
        ) : null}
        {clearable && !disabled && !loading ? (
          <InputClear aria-label={clearLabel} className="mc-input-clear">
            <CloseIcon size={13} />
          </InputClear>
        ) : null}
      </InputGroup>
      {error ? (
        <FieldError className="mc-field-error">{error}</FieldError>
      ) : description ? (
        <FieldDescription className="mc-field-description">{description}</FieldDescription>
      ) : null}
    </Field>
  );
}

export interface PromptFieldProps {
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
  label,
  ariaLabel = "Prompt",
  placeholder,
  sendLabel = "Send",
  value,
  defaultValue,
  onValueChange,
  onSubmit,
  disabled = false,
  loading = false,
  error,
  description,
  rows = 2,
  className,
}: PromptFieldProps) {
  const handleFormSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (disabled || loading) {
      return;
    }
    const formData = new FormData(event.currentTarget);
    const currentText = value ?? String(formData.get("prompt") ?? "");
    const trimmed = currentText.trim();
    if (trimmed.length > 0) {
      onSubmit?.(trimmed);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      if (disabled || loading) {
        return;
      }
      const trimmed = event.currentTarget.value.trim();
      if (trimmed.length > 0) {
        onSubmit?.(trimmed);
      }
    }
  };

  const isEmpty = value !== undefined && value.trim().length === 0;

  return (
    <form className={cx("mc-prompt", className)} onSubmit={handleFormSubmit}>
      <Field invalid={Boolean(error)} disabled={disabled} className="mc-field">
        {label ? <FieldLabel className="mc-field-label">{label}</FieldLabel> : null}
        <div
          className="mc-prompt-box"
          data-error={error ? "true" : undefined}
          data-disabled={disabled ? "true" : undefined}
        >
          <Textarea
            name="prompt"
            rows={rows}
            autoResize
            disabled={disabled}
            aria-label={label ? undefined : ariaLabel}
            {...(placeholder !== undefined ? { placeholder } : {})}
            {...(value !== undefined ? { value } : {})}
            {...(defaultValue !== undefined ? { defaultValue } : {})}
            {...(onValueChange !== undefined
              ? { onValueChange: (next) => onValueChange(next) }
              : {})}
            onKeyDown={handleKeyDown}
            className="mc-prompt-textarea"
          />
          <IconButton
            type="submit"
            variant="primary"
            size="sm"
            shape="circle"
            label={sendLabel}
            loading={loading}
            disabled={disabled || isEmpty}
            icon={<ArrowUpIcon size={15} />}
            className="mc-prompt-send"
          />
        </div>
        {error ? (
          <FieldError className="mc-field-error">{error}</FieldError>
        ) : description ? (
          <FieldDescription className="mc-field-description">{description}</FieldDescription>
        ) : null}
      </Field>
    </form>
  );
}
