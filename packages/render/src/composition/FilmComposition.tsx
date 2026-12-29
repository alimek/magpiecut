import { msToFrames, pictureLayout, titlePlacement } from "@magpiecut/core";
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
  computeCutDurationFrames,
  computeMusicDuckingFactor,
  computeMusicVolumeAtFrame,
  frameRateToFps,
  isStillMedia,
} from "../rules.ts";
import type { FilmCompositionInput } from "../types.ts";
import { TitleOverlay } from "./TitleOverlay.tsx";

type PictureProps = {
  readonly clip: VideoClip;
  readonly media: ResolvedMedia;
  readonly src: string;
  readonly film: FilmCompositionInput;
};

const Picture: React.FC<PictureProps> = ({ clip, media, src, film }) => {
  const frame = useCurrentFrame();
  const layout = pictureLayout(media, film, clip);
  const still = isStillMedia(media);
  const trimBefore = msToFrames(clip.sourceInMs, film.frameRate);
  const zoom = still ? 1 + ((layout.zoom - 1) * frame) / Math.max(1, clip.durationFrames - 1) : 1;
  const background: React.CSSProperties = {
    position: "absolute",
    width: "100%",
    height: "100%",
    objectFit: "cover",
    filter:
      "blur(" + Math.round(Math.min(film.width, film.height) * 0.035) + "px) brightness(0.65)",
    transform: "scale(1.2)",
  };
  const style: React.CSSProperties = {
    position: "absolute",
    left: layout.left * film.width,
    top: layout.top * film.height,
    width: layout.width * film.width,
    height: layout.height * film.height,
  };
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      {layout.mode === "fit" &&
        (layout.width < 1 || layout.height < 1) &&
        (still ? (
          <Img src={src} style={background} />
        ) : (
          <OffthreadVideo src={src} style={background} muted trimBefore={trimBefore} />
        ))}
      {still ? (
        <AbsoluteFill
          style={{
            transform: "scale(" + zoom + ")",
            transformOrigin: layout.focusX * 100 + "% " + layout.focusY * 100 + "%",
          }}
        >
          <Img src={src} style={style} />
        </AbsoluteFill>
      ) : (
        <OffthreadVideo
          muted={!media.hasAudio}
          src={src}
          style={style}
          toneMapped
          trimBefore={trimBefore}
          volume={(localFrame) =>
            computeMusicDuckingFactor(clip.startFrame + localFrame, film.cut.voice, film.frameRate)
          }
        />
      )}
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

export const FilmComposition: React.FC<FilmCompositionInput> = (film) => {
  const { cut, frameRate, media, mediaUrls } = film;
  const mediaById = useMemo(
    () => new Map<string, ResolvedMedia>(media.map((item) => [item.assetId, item])),
    [media],
  );
  // Decided by the picture a title starts on, so it stays put when it runs over a cut.
  const titlePlacementAt = (frame: number) => {
    const shot = cut.video.find(
      (clip) => frame >= clip.startFrame && frame < clip.startFrame + clip.durationFrames,
    );
    const source = shot && mediaById.get(shot.assetId);
    return shot && source ? titlePlacement(pictureLayout(source, film, shot)) : "bottom";
  };
  const filmDurationFrames = useMemo(() => computeCutDurationFrames(cut), [cut]);
  // The player opens a shot this long before it starts, or a cut to a video shows an empty frame.
  const premountFrames = Math.ceil(frameRateToFps(frameRate));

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

        return (
          <Sequence
            durationInFrames={clip.durationFrames}
            from={clip.startFrame}
            key={clip.id}
            name={clip.label}
            premountFor={premountFrames}
          >
            <Picture clip={clip} media={resolved} src={src} film={film} />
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
            <TitleOverlay
              placement={titlePlacementAt(clip.startFrame)}
              clip={{ ...clip, durationFrames: duration }}
            />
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
