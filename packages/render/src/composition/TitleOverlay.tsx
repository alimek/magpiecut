import type { TitleClip } from "@magpiecut/core";
import type React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";

type TitleOverlayProps = {
  readonly placement: "top" | "bottom" | "side";
  readonly clip: TitleClip;
};

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Helvetica Neue", Helvetica, Arial, sans-serif';

export const TitleOverlay: React.FC<TitleOverlayProps> = ({ placement, clip }) => {
  const frame = useCurrentFrame();
  const { fps, height, width } = useVideoConfig();

  const minDim = Math.min(width, height);
  const fadeFrames = Math.max(
    2,
    Math.min(Math.round(fps * 0.35), Math.floor(clip.durationFrames / 3)),
  );

  const opacity =
    clip.durationFrames <= 2
      ? 1
      : interpolate(
          frame,
          [
            0,
            fadeFrames,
            Math.max(fadeFrames, clip.durationFrames - fadeFrames),
            clip.durationFrames,
          ],
          [0, 1, 1, 0],
          { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
        );

  const risePx =
    clip.durationFrames <= 2
      ? 0
      : interpolate(frame, [0, fadeFrames], [Math.round(minDim * 0.014), 0], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        });

  const side = placement === "side";
  const fontSize = Math.round(
    minDim * (clip.style === "subtitle" || side ? 0.038 : clip.style === "closing" ? 0.052 : 0.06),
  );
  return (
    <AbsoluteFill
      style={{
        alignItems: "center",
        justifyContent: side ? "center" : placement === "top" ? "flex-start" : "flex-end",
        padding: side ? width * 0.015 : minDim * 0.025,
        width: side ? "26%" : "100%",
        pointerEvents: "none",
        opacity,
      }}
    >
      <div
        style={{
          backgroundColor: "rgba(11,12,14,0.84)",
          borderRadius: fontSize * 0.25,
          padding: fontSize * 0.27 + "px " + fontSize * 0.55 + "px",
          color: "#FAF8F5",
          fontFamily: FONT_STACK,
          fontSize,
          fontWeight: clip.style === "opening" ? 650 : 500,
          lineHeight: 1.15,
          maxWidth: side ? "100%" : "88%",
          overflowWrap: "anywhere",
          textAlign: "center",
          whiteSpace: "pre-wrap",
          transform: "translateY(" + risePx + "px)",
        }}
      >
        {clip.text}
      </div>
    </AbsoluteFill>
  );
};
