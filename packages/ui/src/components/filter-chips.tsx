import { Toggle, ToggleGroup } from "@ui-sdk/react/toggle";
import { cx } from "../internal/cx.ts";

export interface FilterChipOption {
  readonly value: string;
  readonly label: string;
  readonly count?: number;
  readonly disabled?: boolean;
}

export interface FilterChipsProps {
  readonly options: ReadonlyArray<FilterChipOption>;
  readonly value?: ReadonlyArray<string>;
  readonly defaultValue?: ReadonlyArray<string>;
  readonly onValueChange?: (value: Array<string>) => void;
  readonly multiple?: boolean;
  readonly ariaLabel: string;
  readonly disabled?: boolean;
  readonly className?: string;
}

export function FilterChips({
  options,
  value,
  defaultValue,
  onValueChange,
  multiple = false,
  ariaLabel,
  disabled = false,
  className,
}: FilterChipsProps) {
  return (
    <ToggleGroup
      aria-label={ariaLabel}
      multiple={multiple}
      disabled={disabled}
      {...(value !== undefined ? { value: [...value] } : null)}
      {...(defaultValue !== undefined ? { defaultValue: [...defaultValue] } : null)}
      {...(onValueChange !== undefined
        ? {
            onValueChange: (next) => {
              onValueChange(next);
            },
          }
        : null)}
      className={cx("flex flex-wrap items-center gap-2", className)}
    >
      {options.map((option) => (
        <Toggle
          key={option.value}
          value={option.value}
          disabled={option.disabled ?? false}
          className="group inline-flex h-chip cursor-pointer items-center gap-1 rounded-md border border-border bg-card px-3 font-sans text-sm font-medium text-secondary transition-colors duration-100 hover:not-data-disabled:not-data-pressed:bg-control-hover hover:not-data-disabled:not-data-pressed:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus data-disabled:cursor-not-allowed data-disabled:opacity-40 data-pressed:border-primary data-pressed:bg-primary data-pressed:text-primary-ink motion-reduce:transition-none"
        >
          <span>{option.label}</span>
          {option.count !== undefined ? (
            <span className="text-muted tabular-nums group-data-pressed:text-primary-ink">
              {option.count}
            </span>
          ) : null}
        </Toggle>
      ))}
    </ToggleGroup>
  );
}
