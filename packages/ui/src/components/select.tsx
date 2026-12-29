import { useId } from "react";
import { ChevronDownIcon } from "../icons.tsx";
import { cx } from "../internal/cx.ts";

export interface SelectOption {
  readonly value: string;
  readonly label: string;
  readonly disabled?: boolean;
}

export interface SelectOptionGroup {
  readonly label: string;
  readonly options: ReadonlyArray<SelectOption>;
}

export type SelectEntry = SelectOption | SelectOptionGroup;

export type SelectSize = "sm" | "md";

const SELECT_SIZES: Record<SelectSize, string> = {
  sm: "h-control-sm pl-2.5 pr-8",
  md: "h-control-md pl-3 pr-8",
};

function isGroup(entry: SelectEntry): entry is SelectOptionGroup {
  return "options" in entry;
}

function renderOption(option: SelectOption) {
  return (
    <option
      key={option.value}
      value={option.value}
      disabled={option.disabled ?? false}
      className="bg-elevated text-ink"
    >
      {option.label}
    </option>
  );
}

export interface SelectProps {
  readonly options: ReadonlyArray<SelectEntry>;
  readonly value: string;
  readonly onValueChange: (value: string) => void;
  readonly label?: string;
  readonly ariaLabel?: string;
  readonly description?: string;
  readonly error?: string;
  readonly size?: SelectSize;
  /** Match the surface and type of a select inside a message field. */
  readonly embedded?: boolean;
  readonly disabled?: boolean;
  readonly name?: string;
  readonly className?: string;
}

/**
 * Closed list styled like the rest of the design system that opens the native macOS menu.
 */
export function Select({
  options,
  value,
  onValueChange,
  label,
  ariaLabel,
  description,
  error,
  size = "md",
  embedded = false,
  disabled = false,
  name,
  className,
}: SelectProps) {
  const id = useId();
  const helperId = useId();
  const hasHelper = Boolean(error || description);

  const control = (
    <div
      className={cx("relative inline-flex min-w-0 items-center", !label && !hasHelper && className)}
    >
      <select
        id={label ? id : undefined}
        name={name}
        value={value}
        disabled={disabled}
        aria-label={label ? undefined : ariaLabel}
        aria-invalid={error ? true : undefined}
        aria-describedby={hasHelper ? helperId : undefined}
        onChange={(event) => onValueChange(event.target.value)}
        className={cx(
          "w-full min-w-0 cursor-pointer appearance-none truncate rounded-md border font-sans font-medium text-ink transition-colors duration-100 outline-none select-none hover:not-disabled:border-border-strong hover:not-disabled:bg-control-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus active:not-disabled:bg-control-pressed disabled:cursor-not-allowed disabled:opacity-40 motion-reduce:transition-none",
          error ? "border-danger" : "border-border",
          SELECT_SIZES[size],
          embedded ? "bg-input" : "bg-control",
          embedded || size === "sm" ? "text-sm" : "text-md",
        )}
      >
        {options.map((entry) =>
          isGroup(entry) ? (
            <optgroup key={entry.label} label={entry.label} className="bg-elevated text-secondary">
              {entry.options.map(renderOption)}
            </optgroup>
          ) : (
            renderOption(entry)
          ),
        )}
      </select>
      <span
        aria-hidden="true"
        className={cx(
          "pointer-events-none absolute right-2.5 inline-flex shrink-0 items-center text-secondary",
          disabled && "opacity-40",
        )}
      >
        <ChevronDownIcon size={14} />
      </span>
    </div>
  );

  if (!label && !hasHelper) {
    return control;
  }

  return (
    <div className={cx("flex min-w-0 flex-col gap-1", className)}>
      {label ? (
        <label htmlFor={id} className="text-sm font-medium text-secondary">
          {label}
        </label>
      ) : null}
      {control}
      {error ? (
        <p id={helperId} role="alert" className="m-0 text-xs text-danger">
          {error}
        </p>
      ) : description ? (
        <p id={helperId} className="m-0 text-xs text-muted">
          {description}
        </p>
      ) : null}
    </div>
  );
}
