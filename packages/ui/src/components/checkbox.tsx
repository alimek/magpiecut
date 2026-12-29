import { Checkbox as SdkCheckbox, CheckboxIndicator } from "@ui-sdk/react/checkbox";
import { CheckIcon, MinusIcon } from "../icons.tsx";
import { cx } from "../internal/cx.ts";
import type { CheckedState } from "../rules/selection.ts";

export interface CheckboxProps {
  readonly checked?: CheckedState;
  readonly defaultChecked?: CheckedState;
  readonly onCheckedChange?: (checked: boolean) => void;
  readonly label?: string;
  readonly description?: string;
  readonly ariaLabel?: string;
  readonly disabled?: boolean;
  readonly error?: boolean;
  readonly className?: string;
}

export function Checkbox({
  checked,
  defaultChecked,
  onCheckedChange,
  label,
  description,
  ariaLabel,
  disabled = false,
  error = false,
  className,
}: CheckboxProps) {
  const sdkChecked = checked === "mixed" ? "indeterminate" : checked;
  const sdkDefaultChecked = defaultChecked === "mixed" ? "indeterminate" : defaultChecked;

  const box = (
    <SdkCheckbox
      disabled={disabled}
      {...(sdkChecked !== undefined ? { checked: sdkChecked } : null)}
      {...(sdkDefaultChecked !== undefined ? { defaultChecked: sdkDefaultChecked } : null)}
      {...(ariaLabel !== undefined && !label ? { "aria-label": ariaLabel } : null)}
      {...(onCheckedChange !== undefined
        ? {
            onCheckedChange: (next) => {
              onCheckedChange(next === true);
            },
          }
        : null)}
      className={cx(
        "mt-0.5 inline-flex size-checkbox shrink-0 cursor-pointer items-center justify-center rounded-xs border bg-input p-0 text-inverse transition-colors duration-100 hover:not-data-disabled:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus data-checked:border-primary data-checked:bg-primary data-checked:text-primary-ink data-disabled:cursor-not-allowed data-indeterminate:border-primary data-indeterminate:bg-primary data-indeterminate:text-primary-ink motion-reduce:transition-none",
        error ? "border-danger" : "border-border-strong",
        !label && className,
      )}
    >
      <CheckboxIndicator className="inline-flex items-center justify-center">
        {(state) =>
          state.indeterminate ? (
            <MinusIcon size={12} strokeWidth={2.5} />
          ) : (
            <CheckIcon size={12} strokeWidth={2.5} />
          )
        }
      </CheckboxIndicator>
    </SdkCheckbox>
  );

  if (!label && !description) {
    return box;
  }

  return (
    <label
      className={cx(
        "inline-flex cursor-pointer items-start gap-2 select-none",
        disabled && "cursor-not-allowed opacity-45",
        className,
      )}
    >
      {box}
      <span className="flex flex-col gap-0.5">
        {label ? <span className="text-md text-ink">{label}</span> : null}
        {description ? <span className="text-xs text-muted">{description}</span> : null}
      </span>
    </label>
  );
}
