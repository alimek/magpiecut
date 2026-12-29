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
      {...(open !== undefined ? { open } : {})}
      {...(defaultOpen !== undefined ? { defaultOpen } : {})}
    >
      <TooltipTrigger render={children} />
      <TooltipContent side={side} sideOffset={6} className={cx("mc-tooltip-content", className)}>
        <span>{content}</span>
        {shortcut ? <kbd className="mc-tooltip-shortcut">{shortcut}</kbd> : null}
      </TooltipContent>
    </SdkTooltip>
  );
}
