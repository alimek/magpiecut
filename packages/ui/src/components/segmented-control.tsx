import {
  SegmentedControl as SdkSegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control";
import { cx } from "../internal/cx.ts";

export interface SegmentedOption {
  readonly value: string;
  readonly label: string;
  readonly disabled?: boolean;
}

export interface SegmentedControlProps {
  readonly options: ReadonlyArray<SegmentedOption>;
  readonly value?: string;
  readonly defaultValue?: string;
  readonly onValueChange?: (value: string) => void;
  readonly ariaLabel: string;
  readonly disabled?: boolean;
  readonly className?: string;
}

export function SegmentedControl({
  options,
  value,
  defaultValue,
  onValueChange,
  ariaLabel,
  disabled = false,
  className,
}: SegmentedControlProps) {
  return (
    <SdkSegmentedControl
      aria-label={ariaLabel}
      disabled={disabled}
      {...(value !== undefined ? { value } : {})}
      {...(defaultValue !== undefined ? { defaultValue } : {})}
      {...(onValueChange !== undefined
        ? {
            onValueChange: (next) => {
              if (next !== null) {
                onValueChange(next);
              }
            },
          }
        : {})}
      className={cx("mc-segmented", className)}
    >
      <SegmentedControlIndicator className="mc-segmented-indicator" />
      {options.map((option) => (
        <SegmentedControlItem
          key={option.value}
          value={option.value}
          disabled={option.disabled ?? false}
          className="mc-segmented-item"
        >
          {option.label}
        </SegmentedControlItem>
      ))}
    </SdkSegmentedControl>
  );
}
