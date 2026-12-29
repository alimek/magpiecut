import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/react/collapsible";
import { useState } from "react";
import type { ReactNode } from "react";
import { cx } from "../internal/cx.ts";
import { ChevronRightIcon } from "../icons.tsx";

export interface DisclosureProps {
  readonly label: string;
  /** Works on the whole content, so it shows only while that is open. */
  readonly action?: ReactNode;
  readonly children: ReactNode;
}

/** Folds away what most people never need. Say in words what is inside or in use. */
export function Disclosure({ label, action, children }: DisclosureProps) {
  const [open, setOpen] = useState(false);
  return (
    <Collapsible open={open} onOpenChange={setOpen} className="flex flex-col gap-2">
      <div
        className={cx("flex items-center justify-between gap-2", action !== undefined && "min-h-7")}
      >
        <CollapsibleTrigger className="group inline-flex cursor-pointer items-center gap-1 rounded-xs border-0 bg-transparent p-0 font-sans text-sm font-medium text-secondary transition-colors duration-100 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus motion-reduce:transition-none">
          <ChevronRightIcon
            size={14}
            className="transition-transform duration-100 group-aria-expanded:rotate-90 motion-reduce:transition-none"
          />
          {label}
        </CollapsibleTrigger>
        {open ? action : null}
      </div>
      <CollapsiblePanel className="flex flex-col gap-2">{children}</CollapsiblePanel>
    </Collapsible>
  );
}
