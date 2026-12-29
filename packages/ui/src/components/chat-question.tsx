import { Toolbar, ToolbarButton } from "@ui-sdk/react/toolbar";
import { useId } from "react";
import type { ReactNode } from "react";
import { CheckIcon } from "../icons.tsx";
import { cx } from "../internal/cx.ts";

export interface ChatChoice {
  readonly value: string;
  readonly label: string;
  readonly picture?: ReactNode;
  readonly detail?: string;
}

export interface ChatQuestionProps {
  readonly question: string;
  readonly choices: ReadonlyArray<ChatChoice>;
  readonly decideLabel: string;
  /** A null value delegates the choice. Omit the answer until a choice is made. */
  readonly answer?: string | null;
  readonly onAnswer: (value: string | null) => void;
}

export function ChatAnswer({
  choice,
  selected,
  onClick,
}: {
  readonly choice: ChatChoice;
  readonly selected: boolean;
  readonly onClick: () => void;
}) {
  return (
    <ToolbarButton
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cx(
        "flex min-w-0 cursor-pointer items-center gap-2.5 rounded-md border bg-control p-2 text-left text-ink hover:not-data-disabled:bg-control-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus data-disabled:cursor-default",
        selected ? "border-primary" : "border-border data-disabled:text-muted",
      )}
    >
      {choice.picture ? (
        <span
          aria-hidden="true"
          className="relative h-thumb-sm-h w-12 shrink-0 overflow-hidden rounded-xs"
        >
          {choice.picture}
        </span>
      ) : null}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5 wrap-anywhere">
        <span className="text-sm font-medium">{choice.label}</span>
        {choice.detail ? (
          <span className="font-mono text-xs text-muted">{choice.detail}</span>
        ) : null}
      </span>
      {selected ? <CheckIcon size={14} className="shrink-0" /> : null}
    </ToolbarButton>
  );
}

export function ChatQuestion({
  question,
  choices,
  decideLabel,
  answer,
  onAnswer,
}: ChatQuestionProps) {
  const id = useId();
  return (
    <div className="@container flex flex-col gap-2.5">
      <p id={id} className="m-0 text-md wrap-anywhere text-ink">
        {question}
      </p>
      <Toolbar
        aria-labelledby={id}
        disabled={answer !== undefined}
        className="grid grid-cols-1 gap-2 @sm:grid-cols-2"
      >
        {choices.map((choice) => (
          <ChatAnswer
            key={choice.value}
            choice={choice}
            selected={answer === choice.value}
            onClick={() => onAnswer(choice.value)}
          />
        ))}
        <ToolbarButton
          type="button"
          aria-pressed={answer === null}
          onClick={() => onAnswer(null)}
          className="col-span-full inline-flex min-h-control-sm cursor-pointer items-center gap-2 justify-self-start rounded-md px-3 text-sm font-medium text-secondary hover:not-data-disabled:bg-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus data-disabled:cursor-default"
        >
          {decideLabel}
          {answer === null ? <CheckIcon size={14} /> : null}
        </ToolbarButton>
      </Toolbar>
    </div>
  );
}
