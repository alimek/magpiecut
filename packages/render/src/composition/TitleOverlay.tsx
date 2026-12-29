import type { TitleClip } from "@magpiecut/core";
import { useLayoutEffect, useRef } from "react";
import type React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { titleMotion } from "../rules.ts";

type TitleOverlayProps = {
  readonly placement: "top" | "bottom" | "side";
  readonly clip: TitleClip;
};

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Helvetica Neue", Helvetica, Arial, sans-serif';

// FilmTitle stops as fractions of the full frame. Sizing the gradient itself to a
// fraction of the frame can leave a bright seam at the edge when pixels round.
const shade = {
  standard: {
    title:
      "#050608cc, #050608b3 14.4%, #0506088f 27.36%, #05060870 36%, #05060833 48.96%, #0506080d 61.2%, transparent 72%",
    caption:
      "#050608c2, #050608ad 11.2%, #05060891 16.64%, #0506084d 23.04%, #05060814 28.16%, transparent 32%",
  },
  tall: {
    title:
      "#0506089e, #050608a8 23.1%, #05060899 36.3%, #05060873 46.2%, #05060833 55.44%, #0506080f 61.38%, transparent 66%",
    caption:
      "#0506089e, #050608ad 13.8%, #050608a8 23.92%, #05060873 30.36%, #0506082e 37.72%, #0506080d 42.78%, transparent 46%",
  },
  side: "linear-gradient(to right, #05060880, #05060875 20.8%, transparent 26%)",
};

const sizes = {
  tall: { opening: 0.16, longOpening: 0.11, closing: 0.09, subtitle: 0.054 },
  standard: { opening: 0.12, longOpening: 0.08, closing: 0.07, subtitle: 0.042 },
};

// Measure with the actual system font, before paint. Normal word wrapping keeps each word
// intact, so an overlong word increases scrollWidth even when it occupies a line by itself.
function fitTitle(element: HTMLDivElement, size: number, lineHeight: number) {
  const fits = (px: number) => {
    element.style.fontSize = px + "px";
    return (
      element.scrollWidth <= element.clientWidth &&
      element.offsetHeight <= Math.ceil(2 * px * lineHeight)
    );
  };
  if (fits(size)) {
    return;
  }
  let low = 1;
  let high = size;
  while (high - low > 1) {
    const mid = Math.floor((low + high) / 2);
    if (fits(mid)) {
      low = mid;
    } else {
      high = mid;
    }
  }
  element.style.fontSize = low + "px";
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({ placement, clip }) => {
  const frame = useCurrentFrame();
  const { fps, height, width } = useVideoConfig();
  const tall = height > width;
  const side = placement === "side";
  const caption = clip.style === "subtitle";
  const opening = clip.style === "opening";
  const text = clip.text.trim();
  const lines = text.split(/\r?\n/u);
  const words = lines.length > 2 ? lines.join(" ") : text;
  const unit = Math.min(width, height);
  const shape = tall ? "tall" : "standard";
  const stops = caption ? shade[shape].caption : shade[shape].title;
  const direction = placement === "top" ? "to bottom" : "to top";
  const size = Math.round(
    unit * sizes[shape][opening && text.length > 24 ? "longOpening" : clip.style],
  );
  const lineHeight = caption ? 1.3 : opening ? 1.04 : 1.12;
  const inset = tall ? (placement === "top" ? 0.12 : 0.16) : caption ? 0.055 : 0.102;
  const margin = side ? 0.015 : tall ? 0.072 : caption ? 0.082 : width === height ? 0.09 : 0.073;
  const textWidth = width * ((side ? 0.26 : 1) - 2 * margin);
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (ref.current) {
      fitTitle(ref.current, size, lineHeight);
    }
  }, [words, size, textWidth, lineHeight]);

  if (!words) {
    return null;
  }
  const { opacity, scale } = titleMotion(clip, frame, fps);
  const settle = scale !== 1 && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const shadow = unit / 432;
  return (
    <AbsoluteFill
      style={{
        backgroundImage: side ? shade.side : `linear-gradient(${direction}, ${stops})`,
        boxSizing: "border-box",
        justifyContent: side ? "center" : placement === "top" ? "flex-start" : "flex-end",
        paddingBlock: side ? 0 : height * inset,
        pointerEvents: "none",
        opacity,
      }}
    >
      <div
        ref={ref}
        style={{
          flexShrink: 0,
          alignSelf: side ? "flex-start" : "center",
          marginInline: width * margin,
          width: textWidth,
          color: "#f5f5f5",
          fontFamily: FONT_STACK,
          fontWeight: caption ? 500 : 600,
          letterSpacing: caption ? "-0.005em" : opening ? "-0.025em" : "-0.015em",
          lineHeight,
          textAlign: "center",
          textShadow: `0 ${shadow}px ${3 * shadow}px #0000008c, 0 0 ${18 * shadow}px #00000073`,
          whiteSpace: "pre-line",
          textWrap: "balance",
          transform: settle ? `scale(${scale})` : undefined,
        }}
      >
        {words}
      </div>
    </AbsoluteFill>
  );
};
