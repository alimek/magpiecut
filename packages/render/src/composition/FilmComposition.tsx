import {
  cameraAt,
  colourValues,
  handles,
  playbackRate,
  soundOf,
  pictureLayout,
  titlePlacement,
} from "@magpiecut/core";
import type { GraphicClip, ResolvedMedia, VideoClip } from "@magpiecut/core";
import type React from "react";
import { useCallback, useMemo, useRef, useState } from "react";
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
  trimFrames,
  shotGain,
  shotFilter,
  transitionAt,
} from "../rules.ts";
import type { FilmCompositionInput } from "../types.ts";
import { TitleOverlay } from "./TitleOverlay.tsx";

/** The backdrop is this much smaller than the film. Blurred, nobody can tell. */
const BACKDROP_SCALE = 1 / 16;

/** Draws the picture itself, covering the film, so a video is not decoded a second time. */
const drawBackdrop = (canvas: HTMLCanvasElement | null, picture: CanvasImageSource) => {
  const context = canvas?.getContext("2d");
  if (!canvas || !context) {
    return;
  }
  const [width, height] =
    "videoWidth" in picture
      ? [picture.videoWidth, picture.videoHeight]
      : "naturalWidth" in picture
        ? [picture.naturalWidth, picture.naturalHeight]
        : [0, 0];
  if (!width || !height) {
    return;
  }
  const scale = Math.max(canvas.width / width, canvas.height / height);
  const blur = Math.min(canvas.width, canvas.height) * 0.035;
  context.filter = "blur(" + blur + "px) brightness(0.65)";
  context.imageSmoothingQuality = "medium";
  context.drawImage(
    picture,
    (canvas.width - width * scale) / 2,
    (canvas.height - height * scale) / 2,
    width * scale,
    height * scale,
  );
};

/** Remotion takes the number 0 for "not chosen" and then chooses by itself. As text it counts. */
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Its types only allow a number.
const streamIndex = (track: number): number => String(track) as never;

type PictureProps = {
  readonly clip: VideoClip;
  readonly before: number;
  readonly outgoing: VideoClip["transitionIn"];
  readonly media: ResolvedMedia;
  readonly src: string;
  readonly film: FilmCompositionInput;
};

const Picture: React.FC<PictureProps> = ({ clip, media, src, film, before, outgoing }) => {
  const frame = useCurrentFrame() - before;
  const layout = pictureLayout(media, film, clip);
  const [brokenSrc, setBrokenSrc] = useState<string>();
  const { lost } = film.mediaUrls;
  const broken = lost !== undefined && brokenSrc === src;
  const still = broken || isStillMedia(media);
  const rate = playbackRate(clip);
  const trimBefore = Math.max(0, trimFrames(clip, film.frameRate) - before * rate);
  const camera = cameraAt(
    layout,
    clip.movement,
    still,
    frame / Math.max(1, clip.durationFrames - 1),
  );
  const { opacity, cover } = transitionAt(clip, frame);
  const track = film.soundTracks?.[clip.assetId];
  const amplify = (clip.sound?.gainDb ?? 0) > 0;
  const backdrop = useRef<HTMLCanvasElement>(null);
  const showBackdrop = layout.mode === "fit" && (layout.width < 1 || layout.height < 1);
  const onPicture = useCallback(
    (picture: CanvasImageSource) => drawBackdrop(backdrop.current, picture),
    [],
  );
  const style: React.CSSProperties = {
    position: "absolute",
    left: layout.left * film.width,
    top: layout.top * film.height,
    width: layout.width * film.width,
    height: layout.height * film.height,
  };
  return (
    <>
      <AbsoluteFill style={{ overflow: "hidden", opacity, filter: shotFilter(clip) }}>
        {showBackdrop && (
          <canvas
            height={Math.round(film.height * BACKDROP_SCALE)}
            ref={backdrop}
            // Larger than the film, because a blur fades at the edges.
            style={{ height: "100%", position: "absolute", scale: "1.2", width: "100%" }}
            width={Math.round(film.width * BACKDROP_SCALE)}
          />
        )}
        <AbsoluteFill
          style={{
            transform:
              camera.scale === 1
                ? undefined
                : `translate(${camera.x * 100}%,${camera.y * 100}%) scale(${camera.scale})`,
          }}
        >
          {still ? (
            <Img onImageFrame={onPicture} src={broken ? lost : src} style={style} />
          ) : (
            <OffthreadVideo
              {...(track === undefined ? null : { audioStreamIndex: streamIndex(track) })}
              muted={!media.hasAudio || soundOf(clip).muted}
              playbackRate={rate}
              useWebAudioApi={amplify}
              crossOrigin={amplify ? "anonymous" : undefined}
              // A copy from Photos can take longer than the premount. Waiting is better than skipping.
              pauseWhenBuffering
              // The file can disappear while the film is open.
              onError={lost === undefined ? undefined : () => setBrokenSrc(src)}
              onVideoFrame={showBackdrop ? onPicture : undefined}
              src={src}
              style={style}
              toneMapped
              trimBefore={trimBefore}
              volume={(localFrame) =>
                shotGain(clip, localFrame - before, outgoing) *
                computeMusicDuckingFactor(
                  clip.startFrame + localFrame - before,
                  film.cut.voice,
                  film.frameRate,
                )
              }
            />
          )}
        </AbsoluteFill>
      </AbsoluteFill>
      {cover > 0 && (
        <AbsoluteFill
          style={{
            backgroundColor: clip.transitionIn?.kind === "dipWhite" ? "white" : "black",
            opacity: cover,
          }}
        />
      )}
    </>
  );
};

function FilmFade({ frames, out }: { readonly frames: number; readonly out: boolean }) {
  const progress = useCurrentFrame() / Math.max(1, frames - 1);
  return (
    <AbsoluteFill
      style={{
        backgroundColor: "black",
        opacity: out ? (frames === 1 ? 1 : progress) : 1 - progress,
      }}
    />
  );
}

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

// Keep only the playing pictures and the next second of footage subscribed to the
// clock. A long film would otherwise update hundreds of Sequences on every tick.
function PictureTrack({
  film,
  shots,
  mediaById,
  premountFrames,
}: {
  readonly film: FilmCompositionInput;
  readonly shots: ReadonlyArray<VideoClip>;
  readonly mediaById: ReadonlyMap<string, ResolvedMedia>;
  readonly premountFrames: number;
}) {
  const frame = useCurrentFrame();
  const { mediaUrls } = film;
  const windows = useMemo(
    () =>
      shots.map((clip, index) => {
        const next = shots[index + 1];
        const { before, after } = handles(clip, next);
        const resolved = mediaById.get(clip.assetId);
        const src = mediaUrls.assets[clip.assetId];
        if (!resolved || !src) {
          return null;
        }

        return {
          start: clip.startFrame - before - premountFrames,
          end: clip.startFrame + clip.durationFrames + after,
          picture: (
            <Sequence
              durationInFrames={clip.durationFrames + before + after}
              from={clip.startFrame - before}
              key={clip.id}
              name={clip.label}
              premountFor={premountFrames}
            >
              <Picture
                before={before}
                outgoing={next?.transitionIn}
                clip={clip}
                media={resolved}
                src={src}
                film={film}
              />
            </Sequence>
          ),
        };
      }),
    [film, shots, mediaById, mediaUrls, premountFrames],
  );
  return windows
    .filter((item) => item && frame >= item.start && frame < item.end)
    .map((item) => item?.picture);
}

export const FilmComposition: React.FC<FilmCompositionInput> = (film) => {
  const { cut, frameRate, media, mediaUrls } = film;
  const shots = useMemo(
    () => cut.video.toSorted((a, b) => a.startFrame - b.startFrame),
    [cut.video],
  );
  const temperatures = useMemo(
    () => [
      ...new Set(
        shots
          .flatMap(({ colour }) => (colour ? [colourValues(colour).warmth] : []))
          .filter(Boolean),
      ),
    ],
    [shots],
  );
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
      {temperatures.length > 0 && (
        <svg width="0" height="0">
          <defs>
            {temperatures.map((warmth) => (
              <filter key={warmth} id={`temperature-${warmth}`} colorInterpolationFilters="sRGB">
                <feColorMatrix
                  type="matrix"
                  values={`${1 + warmth / 400} 0 0 0 0  0 1 0 0 0  0 0 ${1 - warmth / 400} 0 0  0 0 0 1 0`}
                />
              </filter>
            ))}
          </defs>
        </svg>
      )}
      <PictureTrack
        film={film}
        shots={shots}
        mediaById={mediaById}
        premountFrames={premountFrames}
      />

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

      {!!cut.fadeInFrames && (
        <Sequence durationInFrames={cut.fadeInFrames}>
          <FilmFade frames={cut.fadeInFrames} out={false} />
        </Sequence>
      )}
      {!!cut.fadeOutFrames && (
        <Sequence
          from={filmDurationFrames - cut.fadeOutFrames}
          durationInFrames={cut.fadeOutFrames}
        >
          <FilmFade frames={cut.fadeOutFrames} out />
        </Sequence>
      )}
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
