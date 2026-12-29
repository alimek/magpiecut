import {
  ScrollArea as SdkScrollArea,
  ScrollAreaContent,
  ScrollAreaScrollbar,
  ScrollAreaThumb,
  ScrollAreaViewport,
} from "@ui-sdk/react/scroll-area";
import type { CSSProperties, ReactNode } from "react";
import { cx } from "../internal/cx.ts";

export interface ScrollAreaProps {
  readonly children: ReactNode;
  readonly ariaLabel: string;
  readonly orientation?: "vertical" | "horizontal" | "both";
  readonly className?: string;
  readonly style?: CSSProperties;
}

export function ScrollArea({
  children,
  ariaLabel,
  orientation = "vertical",
  className,
  style,
}: ScrollAreaProps) {
  const showVertical = orientation === "vertical" || orientation === "both";
  const showHorizontal = orientation === "horizontal" || orientation === "both";

  return (
    <SdkScrollArea
      className={cx("group relative overflow-hidden rounded-md", className)}
      {...(style !== undefined ? { style } : null)}
    >
      <ScrollAreaViewport role="region" aria-label={ariaLabel} className="size-full overflow-auto">
        <ScrollAreaContent>{children}</ScrollAreaContent>
      </ScrollAreaViewport>
      {showVertical ? (
        <ScrollAreaScrollbar
          orientation="vertical"
          className="absolute top-0.5 right-0.5 bottom-0.5 z-10 flex w-2 flex-col p-0.5 opacity-0 transition-opacity duration-100 group-hover:opacity-100 data-visible:opacity-100 motion-reduce:transition-none"
        >
          <ScrollAreaThumb className="shrink-0 rounded-full bg-border-strong hover:bg-muted" />
        </ScrollAreaScrollbar>
      ) : null}
      {showHorizontal ? (
        <ScrollAreaScrollbar
          orientation="horizontal"
          className="absolute right-0.5 bottom-0.5 left-0.5 z-10 flex h-2 p-0.5 opacity-0 transition-opacity duration-100 group-hover:opacity-100 data-visible:opacity-100 motion-reduce:transition-none"
        >
          <ScrollAreaThumb className="shrink-0 rounded-full bg-border-strong hover:bg-muted" />
        </ScrollAreaScrollbar>
      ) : null}
    </SdkScrollArea>
  );
}
