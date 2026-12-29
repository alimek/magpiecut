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
      {...(sdkChecked !== undefined ? { checked: sdkChecked } : {})}
      {...(sdkDefaultChecked !== undefined ? { defaultChecked: sdkDefaultChecked } : {})}
      {...(ariaLabel !== undefined && !label ? { "aria-label": ariaLabel } : {})}
      {...(onCheckedChange !== undefined
        ? {
            onCheckedChange: (next) => {
              onCheckedChange(next === true);
            },
          }
        : {})}
      data-error={error ? "true" : undefined}
      className={cx("mc-checkbox", !label && className)}
    >
      <CheckboxIndicator className="mc-checkbox-indicator">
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
      className={cx("mc-checkbox-row", className)}
      data-disabled={disabled ? "true" : undefined}
    >
      {box}
      <span className="mc-checkbox-text">
        {label ? <span className="mc-checkbox-label">{label}</span> : null}
        {description ? <span className="mc-checkbox-desc">{description}</span> : null}
      </span>
    </label>
  );
}
