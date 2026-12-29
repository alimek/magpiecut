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
  readonly size?: "sm" | "md";
  readonly wrap?: boolean;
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
  size = "md",
  wrap = true,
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
      className={cx(
        "flex items-center",
        wrap ? "flex-wrap gap-2" : "flex-nowrap gap-1.5",
        className,
      )}
    >
      {options.map((option) => (
        <Toggle
          key={option.value}
          value={option.value}
          disabled={option.disabled ?? false}
          className={cx(
            "group inline-flex cursor-pointer items-center gap-1 rounded-md border border-border bg-card font-sans text-sm font-medium whitespace-nowrap text-secondary transition-colors duration-100 hover:not-data-disabled:not-data-pressed:bg-control-hover hover:not-data-disabled:not-data-pressed:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus data-disabled:cursor-not-allowed data-disabled:opacity-40 data-pressed:border-primary data-pressed:bg-primary data-pressed:text-primary-ink motion-reduce:transition-none",
            size === "sm" ? "h-control-sm px-2" : "h-chip px-3",
          )}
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
