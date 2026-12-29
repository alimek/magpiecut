import { Field, FieldDescription } from "@ui-sdk/react/field";
import { Textarea } from "@ui-sdk/react/textarea";
import { useState } from "react";
import type { ReactNode, Ref } from "react";
import { ArrowUpIcon, StopIcon } from "../icons.tsx";
import { cx } from "../internal/cx.ts";
import { messageToSend } from "../rules/message.ts";
import { IconButton } from "./button.tsx";

export interface MessageFieldProps {
  readonly size?: "chat" | "start";
  readonly inputRef?: Ref<HTMLTextAreaElement>;
  readonly ariaLabel: string;
  readonly placeholder: string;
  readonly value: string;
  readonly onValueChange: (value: string) => void;
  readonly sendDisabled?: boolean;
  readonly sendLabel: string;
  readonly onSend: (text: string) => void;
  /** While present, Stop replaces Send. The next draft stays editable. */
  readonly stop?: { readonly label: string; readonly onClick: () => void };
  readonly disabledReason?: string;
  readonly model?: ReactNode;
  readonly source?: ReactNode;
}

export function MessageField({
  size = "chat",
  inputRef,
  ariaLabel,
  placeholder,
  value,
  onValueChange,
  sendDisabled = false,
  sendLabel,
  onSend,
  stop,
  disabledReason,
  model,
  source,
}: MessageFieldProps) {
  const [composing, setComposing] = useState(false);
  const disabled = Boolean(disabledReason);
  const text = messageToSend(value, {
    composing,
    working: Boolean(stop),
    disabled: disabled || sendDisabled,
  });
  const send = () => {
    if (text !== null) {
      onSend(text);
    }
  };

  return (
    <Field className="flex min-w-0 flex-col gap-1">
      <div
        className={cx(
          "flex min-w-0 flex-col border border-border-strong bg-input focus-within:border-focus",
          size === "start" ? "gap-5 rounded-xl p-4" : "gap-3 rounded-lg p-3",
        )}
      >
        <Textarea
          ref={inputRef}
          aria-label={ariaLabel}
          placeholder={placeholder}
          value={value}
          onValueChange={onValueChange}
          disabled={disabled}
          rows={1}
          autoResize
          submitShortcut="enter"
          onSubmit={send}
          onCompositionStart={() => setComposing(true)}
          onCompositionEnd={() => setComposing(false)}
          className={cx(
            "max-h-prompt-max min-w-0 resize-none bg-transparent p-0 text-ink outline-none placeholder:text-muted disabled:opacity-45",
            size === "start" ? "text-base" : "text-md",
          )}
        />
        <div className="flex items-end justify-end gap-2">
          {model || source ? (
            <fieldset
              disabled={disabled || Boolean(stop)}
              className="flex min-w-0 flex-1 flex-wrap gap-2"
            >
              {model}
              {source}
            </fieldset>
          ) : null}
          <IconButton
            variant="primary"
            size="sm"
            shape="circle"
            label={stop?.label ?? sendLabel}
            icon={
              stop ? <StopIcon size={12} className="fill-current" /> : <ArrowUpIcon size={14} />
            }
            onClick={stop?.onClick ?? send}
            disabled={!stop && text === null}
            className={cx("shrink-0", Boolean(model || source) && "mb-0.5")}
          />
        </div>
      </div>
      {disabledReason ? (
        <FieldDescription className="text-xs wrap-anywhere text-secondary">
          {disabledReason}
        </FieldDescription>
      ) : null}
    </Field>
  );
}
