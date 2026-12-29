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
      {...(value !== undefined ? { value: [...value] } : {})}
      {...(defaultValue !== undefined ? { defaultValue: [...defaultValue] } : {})}
      {...(onValueChange !== undefined
        ? {
            onValueChange: (next) => {
              onValueChange(next);
            },
          }
        : {})}
      className={cx("mc-chips", className)}
    >
      {options.map((option) => (
        <Toggle
          key={option.value}
          value={option.value}
          disabled={option.disabled ?? false}
          className="mc-chip"
        >
          <span>{option.label}</span>
          {option.count !== undefined ? (
            <span className="mc-chip-count">{option.count}</span>
          ) : null}
        </Toggle>
      ))}
    </ToggleGroup>
  );
}
