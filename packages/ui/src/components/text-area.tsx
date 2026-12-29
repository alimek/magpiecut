import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Textarea } from "@ui-sdk/react/textarea";

export interface TextAreaProps {
  readonly label: string;
  readonly placeholder?: string;
  readonly value: string;
  readonly onValueChange: (value: string) => void;
  readonly disabled?: boolean;
}

export function TextArea({ label, disabled = false, ...props }: TextAreaProps) {
  return (
    <Field disabled={disabled} className="flex min-w-0 flex-col gap-1 data-disabled:opacity-45">
      <FieldLabel className="text-sm font-medium text-secondary">{label}</FieldLabel>
      <Textarea
        {...props}
        disabled={disabled}
        rows={2}
        autoResize
        className="max-h-28 min-h-14 min-w-0 resize-none rounded-md border border-border bg-input px-3 py-2 text-md text-ink outline-none placeholder:text-muted focus:border-focus focus:outline-2 focus:outline-border-subtle hover:enabled:border-border-strong disabled:cursor-not-allowed"
      />
    </Field>
  );
}
