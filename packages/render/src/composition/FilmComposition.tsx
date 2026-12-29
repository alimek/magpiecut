import { msToFrames } from "@magpiecut/core";
import type { GraphicClip, ResolvedMedia, VideoClip } from "@magpiecut/core";
import type React from "react";
import { useMemo } from "react";
import {
  AbsoluteFill,
  Audio,
  Img,
  OffthreadVideo,
  Sequence,
  interpolate,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import {
  DEFAULT_DUCKING_CONFIG,
  computeCropLayout,
  computeCutDurationFrames,
  computeKenBurnsTransform,
  computeMusicDuckingFactor,
  computeMusicVolumeAtFrame,
  isStillMedia,
} from "../rules.ts";
import type { FilmCompositionInput } from "../types.ts";
import { TitleOverlay } from "./TitleOverlay.tsx";

type StillClipLayerProps = {
  readonly clip: VideoClip;
  readonly media: ResolvedMedia;
  readonly src: string;
};

const StillClipLayer: React.FC<StillClipLayerProps> = ({ clip, media, src }) => {
  const frame = useCurrentFrame();
  const { height, width } = useVideoConfig();

  const crop = computeCropLayout(media.width, media.height, width, height);
  const move = computeKenBurnsTransform(clip.id, frame, clip.durationFrames);

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <Img
        src={src}
        style={{
          height: "100%",
          objectFit: "cover",
          objectPosition: `${crop.objectPositionX * 100}% ${crop.objectPositionY * 100}%`,
          transform: `translate3d(${move.translateXPercent}%, ${move.translateYPercent}%, 0) scale(${move.scale})`,
          width: "100%",
          willChange: "transform",
        }}
      />
    </AbsoluteFill>
  );
};

type GraphicLayerProps = {
  readonly clip: GraphicClip;
  readonly src: string;
};

const GraphicLayer: React.FC<GraphicLayerProps> = ({ clip, src }) => {
  const frame = useCurrentFrame();
  const { fps, height, width } = useVideoConfig();
  const fadeFrames = Math.max(
    2,
    Math.min(Math.round(fps * 0.25), Math.floor(clip.durationFrames / 3)),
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

  return (
    <AbsoluteFill
      style={{
        alignItems: "center",
        justifyContent: "center",
        opacity,
        padding: `${Math.round(height * 0.06)}px ${Math.round(width * 0.06)}px`,
        pointerEvents: "none",
      }}
    >
      <Img
        src={src}
        style={{
          maxHeight: "100%",
          maxWidth: "100%",
          objectFit: "contain",
        }}
      />
    </AbsoluteFill>
  );
};

export const FilmComposition: React.FC<FilmCompositionInput> = ({
  aspectRatio,
  cut,
  frameRate,
  height,
  media,
  mediaUrls,
  width,
}) => {
  const mediaById = useMemo(
    () => new Map<string, ResolvedMedia>(media.map((item) => [item.assetId, item])),
    [media],
  );
  const filmDurationFrames = useMemo(() => computeCutDurationFrames(cut), [cut]);

  const clampDuration = (startFrame: number, durationFrames: number): number =>
    Math.min(durationFrames, filmDurationFrames - startFrame);

  return (
    <AbsoluteFill style={{ backgroundColor: "#0B0C0E", overflow: "hidden" }}>
      {cut.video.map((clip) => {
        const resolved = mediaById.get(clip.assetId);
        const src = mediaUrls.assets[clip.assetId];
        if (!resolved || !src) {
          return null;
        }

        if (isStillMedia(resolved)) {
          return (
            <Sequence
              durationInFrames={clip.durationFrames}
              from={clip.startFrame}
              key={clip.id}
              name={clip.label}
            >
              <StillClipLayer clip={clip} media={resolved} src={src} />
            </Sequence>
          );
        }

        const crop = computeCropLayout(resolved.width, resolved.height, width, height);
        const trimBefore = msToFrames(clip.sourceInMs, frameRate);

        return (
          <Sequence
            durationInFrames={clip.durationFrames}
            from={clip.startFrame}
            key={clip.id}
            name={clip.label}
          >
            <AbsoluteFill style={{ overflow: "hidden" }}>
              <OffthreadVideo
                muted={!resolved.hasAudio}
                src={src}
                style={{
                  height: "100%",
                  objectFit: "cover",
                  objectPosition: `${crop.objectPositionX * 100}% ${crop.objectPositionY * 100}%`,
                  width: "100%",
                }}
                toneMapped={true}
                trimBefore={trimBefore}
                volume={(localFrame) =>
                  computeMusicDuckingFactor(clip.startFrame + localFrame, cut.voice, frameRate)
                }
              />
            </AbsoluteFill>
          </Sequence>
        );
      })}

      {cut.graphics.map((clip) => {
        const src = mediaUrls.generated[clip.path];
        const duration = clampDuration(clip.startFrame, clip.durationFrames);
        if (!src || duration <= 0) {
          return null;
        }
        return (
          <Sequence
            durationInFrames={duration}
            from={clip.startFrame}
            key={clip.id}
            name={clip.label}
          >
            <GraphicLayer clip={{ ...clip, durationFrames: duration }} src={src} />
          </Sequence>
        );
      })}

      {cut.titles.map((clip) => {
        const duration = clampDuration(clip.startFrame, clip.durationFrames);
        if (duration <= 0) {
          return null;
        }
        return (
          <Sequence
            durationInFrames={duration}
            from={clip.startFrame}
            key={clip.id}
            name={`title:${clip.style}`}
          >
            <TitleOverlay aspectRatio={aspectRatio} clip={{ ...clip, durationFrames: duration }} />
          </Sequence>
        );
      })}

      {cut.voice.map((clip) => {
        const src = mediaUrls.generated[clip.path];
        const duration = clampDuration(clip.startFrame, clip.durationFrames);
        if (!src || duration <= 0) {
          return null;
        }
        return (
          <Sequence durationInFrames={duration} from={clip.startFrame} key={clip.id} name="voice">
            <Audio src={src} volume={1} />
          </Sequence>
        );
      })}

      {cut.music.map((clip) => {
        const src = mediaUrls.generated[clip.path];
        const duration = clampDuration(clip.startFrame, clip.durationFrames);
        if (!src || duration <= 0) {
          return null;
        }
        return (
          <Sequence
            durationInFrames={duration}
            from={clip.startFrame}
            key={clip.id}
            name={clip.title}
          >
            <Audio
              src={src}
              volume={(localFrame) =>
                computeMusicVolumeAtFrame(
                  clip,
                  clip.startFrame + localFrame,
                  cut.voice,
                  frameRate,
                  DEFAULT_DUCKING_CONFIG,
                  filmDurationFrames,
                )
              }
            />
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};
