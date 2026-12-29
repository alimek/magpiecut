import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@ui-sdk/react/popover";
import { useState } from "react";
import type { ReactNode } from "react";
import { ChevronDownIcon } from "../icons.tsx";
import { Button } from "./button.tsx";

interface Props {
  title: string;
  label: string;
  children: ReactNode;
  action: string;
  onAction: () => void;
}

export function ChoicePopover({ title, label, children, action, onAction }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            className="max-w-full min-w-0"
            aria-label={title + ", " + label}
            title={label}
            trailingIcon={<ChevronDownIcon size={14} className="shrink-0" />}
          >
            <span className="block truncate">{label}</span>
          </Button>
        }
      />
      <PopoverContent
        side="top"
        align="start"
        sideOffset={6}
        finalFocus="trigger"
        className="z-50 m-0 flex w-72 flex-col gap-3 rounded-lg border border-border bg-elevated p-4 text-ink shadow-lg"
      >
        <PopoverTitle className="sr-only">{title}</PopoverTitle>
        {children}
        <Button
          onClick={() => {
            setOpen(false);
            onAction();
          }}
        >
          {action}
        </Button>
      </PopoverContent>
    </Popover>
  );
}
