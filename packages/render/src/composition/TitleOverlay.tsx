import type { TitleClip } from "@magpiecut/core";
import type React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import type { AspectRatio } from "../types.ts";

type TitleOverlayProps = {
  readonly aspectRatio: AspectRatio;
  readonly clip: TitleClip;
};

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Helvetica Neue", Helvetica, Arial, sans-serif';

export const TitleOverlay: React.FC<TitleOverlayProps> = ({ aspectRatio, clip }) => {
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

  if (clip.style === "subtitle") {
    const bottomInset =
      aspectRatio === "9:16" ? Math.round(height * 0.14) : Math.round(height * 0.08);
    const fontSize = Math.max(16, Math.round(minDim * 0.038));
    const padY = Math.round(fontSize * 0.34);
    const padX = Math.round(fontSize * 0.65);

    return (
      <AbsoluteFill
        style={{
          alignItems: "center",
          justifyContent: "flex-end",
          paddingBottom: bottomInset,
          paddingLeft: Math.round(width * 0.08),
          paddingRight: Math.round(width * 0.08),
          pointerEvents: "none",
        }}
      >
        <div
          style={{
            backgroundColor: "rgba(11, 12, 14, 0.72)",
            borderRadius: Math.round(fontSize * 0.28),
            color: "#F7F5F0",
            fontFamily: FONT_STACK,
            fontSize,
            fontWeight: 500,
            letterSpacing: "0.01em",
            lineHeight: 1.32,
            maxWidth: "90%",
            opacity,
            padding: `${padY}px ${padX}px`,
            textAlign: "center",
            textShadow: "0 1px 4px rgba(0, 0, 0, 0.55)",
            whiteSpace: "pre-wrap",
          }}
        >
          {clip.text}
        </div>
      </AbsoluteFill>
    );
  }

  const isClosing = clip.style === "closing";
  const fontSize = Math.max(22, Math.round(minDim * (isClosing ? 0.058 : 0.072)));

  return (
    <AbsoluteFill
      style={{
        alignItems: "center",
        background: isClosing
          ? "radial-gradient(ellipse at center, rgba(11, 12, 14, 0.62) 0%, rgba(11, 12, 14, 0.82) 100%)"
          : "linear-gradient(180deg, rgba(11, 12, 14, 0.25) 0%, rgba(11, 12, 14, 0.52) 50%, rgba(11, 12, 14, 0.3) 100%)",
        justifyContent: "center",
        opacity,
        paddingLeft: Math.round(width * 0.1),
        paddingRight: Math.round(width * 0.1),
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          color: "#FAF8F5",
          fontFamily: FONT_STACK,
          fontSize,
          fontWeight: isClosing ? 500 : 650,
          letterSpacing: isClosing ? "0.04em" : "-0.02em",
          lineHeight: 1.15,
          maxWidth: "88%",
          textAlign: "center",
          textShadow: "0 4px 24px rgba(0, 0, 0, 0.55)",
          transform: `translate3d(0, ${risePx}px, 0)`,
          whiteSpace: "pre-wrap",
        }}
      >
        {clip.text}
      </div>
    </AbsoluteFill>
  );
};
