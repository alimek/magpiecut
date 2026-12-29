import { useState } from "react";
import { CheckIcon } from "../icons.tsx";
import { Button } from "./button.tsx";

export interface CreditLineProps {
  readonly label: string;
  readonly credit: string;
  readonly copyLabel: string;
  readonly copiedLabel: string;
  /** Resolves to false when the text did not reach the clipboard. */
  readonly onCopy: (credit: string) => Promise<boolean>;
}

/** Words that have to go out with the film, and a button that copies them. */
export function CreditLine({ label, credit, copyLabel, copiedLabel, onCopy }: CreditLineProps) {
  const [copied, setCopied] = useState<string | null>(null);
  const isCopied = copied === credit;

  return (
    <div className="flex items-center justify-between gap-4 rounded-lg border border-border bg-card px-4 py-3">
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="m-0 text-xs text-muted">{label}</p>
        <p className="m-0 text-sm wrap-anywhere whitespace-pre-line text-ink select-text">
          {credit}
        </p>
      </div>
      <Button
        size="sm"
        variant="secondary"
        className="shrink-0"
        leadingIcon={isCopied ? <CheckIcon size={14} /> : null}
        onClick={async () => {
          if (await onCopy(credit)) {
            setCopied(credit);
          }
        }}
      >
        {isCopied ? copiedLabel : copyLabel}
      </Button>
      <span role="status" className="sr-only">
        {isCopied ? copiedLabel : null}
      </span>
    </div>
  );
}
