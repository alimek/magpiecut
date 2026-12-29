import { Radio, RadioGroup, RadioIndicator } from "@ui-sdk/react/radio";
import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { CheckIcon } from "../icons.tsx";

export interface ListOption {
  readonly value: string;
  readonly title: string;
  readonly subtitle?: string;
  readonly trailing?: ReactNode;
}

export interface OptionListProps {
  readonly options: ReadonlyArray<ListOption>;
  readonly value: string;
  readonly onValueChange: (value: string) => void;
  readonly ariaLabel: string;
}

/** One choice from a list whose options need more than a word, for a dialog. */
export function OptionList({ options, value, onValueChange, ariaLabel }: OptionListProps) {
  const list = useRef<HTMLDivElement>(null);
  // A long list opens at the choice in use.
  useEffect(() => {
    list.current?.querySelector("[data-checked]")?.scrollIntoView({ block: "nearest" });
  }, []);
  return (
    <RadioGroup
      ref={list}
      aria-label={ariaLabel}
      value={value}
      onValueChange={(next) => {
        if (next !== null) {
          onValueChange(next);
        }
      }}
      className="flex flex-col gap-0.5"
    >
      {options.map(({ value: id, title, subtitle, trailing }) => (
        <Radio
          key={id}
          value={id}
          className="flex w-full cursor-pointer items-center gap-3 rounded-md border-0 bg-transparent px-3 py-2 text-left font-sans text-ink transition-colors duration-100 hover:not-data-checked:bg-card focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus data-checked:bg-control motion-reduce:transition-none"
        >
          <span className="inline-flex w-4 shrink-0">
            <RadioIndicator className="inline-flex">
              <CheckIcon size={16} />
            </RadioIndicator>
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="truncate text-md font-medium">{title}</span>
            {subtitle ? <span className="truncate text-xs text-secondary">{subtitle}</span> : null}
          </span>
          {trailing}
        </Radio>
      ))}
    </RadioGroup>
  );
}
