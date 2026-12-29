import { Tooltip as SdkTooltip, TooltipContent, TooltipTrigger } from "@ui-sdk/react/tooltip";
import type { ReactElement } from "react";
import { cx } from "../internal/cx.ts";

export interface TooltipProps {
  readonly content: string;
  readonly shortcut?: string;
  readonly children: ReactElement;
  readonly side?: "top" | "bottom" | "left" | "right";
  readonly open?: boolean;
  readonly defaultOpen?: boolean;
  readonly className?: string;
}

export function Tooltip({
  content,
  shortcut,
  children,
  side = "top",
  open,
  defaultOpen,
  className,
}: TooltipProps) {
  return (
    <SdkTooltip
      {...(open !== undefined ? { open } : null)}
      {...(defaultOpen !== undefined ? { defaultOpen } : null)}
    >
      <TooltipTrigger render={children} />
      <TooltipContent
        side={side}
        sideOffset={6}
        className={cx(
          "pointer-events-none z-50 m-0 inline-flex items-center gap-2 rounded-sm border border-border bg-elevated px-2 py-1 text-xs text-ink shadow-sm",
          className,
        )}
      >
        <span>{content}</span>
        {shortcut ? <kbd className="font-mono text-muted">{shortcut}</kbd> : null}
      </TooltipContent>
    </SdkTooltip>
  );
}
