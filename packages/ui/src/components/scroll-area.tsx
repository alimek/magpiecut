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
    <SdkScrollArea className={cx("mc-scroll-area", className)} style={style}>
      <ScrollAreaViewport role="region" aria-label={ariaLabel} className="mc-scroll-viewport">
        <ScrollAreaContent>{children}</ScrollAreaContent>
      </ScrollAreaViewport>
      {showVertical ? (
        <ScrollAreaScrollbar orientation="vertical" className="mc-scroll-scrollbar">
          <ScrollAreaThumb className="mc-scroll-thumb" />
        </ScrollAreaScrollbar>
      ) : null}
      {showHorizontal ? (
        <ScrollAreaScrollbar orientation="horizontal" className="mc-scroll-scrollbar">
          <ScrollAreaThumb className="mc-scroll-thumb" />
        </ScrollAreaScrollbar>
      ) : null}
    </SdkScrollArea>
  );
}
