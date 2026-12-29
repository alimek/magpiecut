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
  /** Shares the full width of its place between the options, for a narrow panel. */
  readonly fill?: boolean;
  readonly className?: string;
}

export function SegmentedControl({
  options,
  value,
  defaultValue,
  onValueChange,
  ariaLabel,
  disabled = false,
  fill = false,
  className,
}: SegmentedControlProps) {
  return (
    <SdkSegmentedControl
      aria-label={ariaLabel}
      disabled={disabled}
      {...(value !== undefined ? { value } : null)}
      {...(defaultValue !== undefined ? { defaultValue } : null)}
      {...(onValueChange !== undefined
        ? {
            onValueChange: (next) => {
              if (next !== null) {
                onValueChange(next);
              }
            },
          }
        : null)}
      className={cx(
        "relative isolate inline-flex items-center gap-0.5 rounded-md border border-border-subtle bg-panel p-0.5 data-disabled:opacity-45",
        fill && "w-full",
        className,
      )}
    >
      <SegmentedControlIndicator
        className="pointer-events-none absolute z-0 rounded-sm bg-primary transition-all duration-150 motion-reduce:transition-none"
        style={{
          left: "var(--segmented-control-indicator-left, 0px)",
          top: "var(--segmented-control-indicator-top, 2px)",
          width: "var(--segmented-control-indicator-width, 0px)",
          height: "var(--segmented-control-indicator-height, 28px)",
        }}
      />
      {options.map((option) => (
        <SegmentedControlItem
          key={option.value}
          value={option.value}
          disabled={option.disabled ?? false}
          className={cx(
            fill ? "grow px-1.5" : "px-3",
            "relative z-1 inline-flex h-control-sm cursor-pointer items-center justify-center gap-1 rounded-sm border-0 bg-transparent font-sans text-sm font-medium whitespace-nowrap text-secondary transition-colors duration-100 hover:not-data-checked:not-data-disabled:text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus data-checked:text-primary-ink data-disabled:cursor-not-allowed data-disabled:opacity-40 motion-reduce:transition-none",
          )}
        >
          {option.label}
        </SegmentedControlItem>
      ))}
    </SdkSegmentedControl>
  );
}
