import type { Cut, FrameRate, ResolvedMedia } from "@magpiecut/core";
import { Player, Thumbnail } from "@remotion/player";
import type { CallbackListener, PlayerRef } from "@remotion/player";
import type React from "react";
import { useCallback, useEffect, useImperativeHandle, useMemo, useRef } from "react";
import { FilmComposition } from "../composition/FilmComposition.tsx";
import { computeCutDurationFrames, frameRateToFps } from "../rules.ts";
import type { AspectRatio, CutPreviewHandle, FilmCompositionInput, MediaUrlMap } from "../types.ts";

export type CutPreviewProps = {
  readonly aspectRatio: AspectRatio;
  readonly className?: string;
  readonly controls?: boolean;
  readonly cut: Cut;
  readonly frameRate: FrameRate;
  readonly height: number;
  readonly initialFrame?: number;
  readonly loop?: boolean;
  readonly media: ReadonlyArray<ResolvedMedia>;
  readonly mediaUrls: MediaUrlMap;
  readonly muted?: boolean;
  readonly onEnded?: () => void;
  readonly onError?: (error: Error) => void;
  readonly onFrameChange?: (frame: number) => void;
  readonly onPlayStateChange?: (playing: boolean) => void;
  readonly ref?: React.Ref<CutPreviewHandle>;
  readonly style?: React.CSSProperties;
  readonly width: number;
};

export const CutPreview: React.FC<CutPreviewProps> = ({
  aspectRatio,
  className,
  controls = false,
  cut,
  frameRate,
  height,
  initialFrame,
  loop = false,
  media,
  mediaUrls,
  muted = false,
  onEnded,
  onError,
  onFrameChange,
  onPlayStateChange,
  ref,
  style,
  width,
}) => {
  const playerRef = useRef<PlayerRef>(null);

  const durationInFrames = useMemo(() => Math.max(1, computeCutDurationFrames(cut)), [cut]);
  const fps = useMemo(() => frameRateToFps(frameRate), [frameRate]);

  const inputProps = useMemo<FilmCompositionInput>(
    () => ({
      aspectRatio,
      cut,
      frameRate,
      height,
      media,
      mediaUrls,
      width,
    }),
    [aspectRatio, cut, frameRate, height, media, mediaUrls, width],
  );

  useImperativeHandle(
    ref,
    () => ({
      getCurrentFrame: () => playerRef.current?.getCurrentFrame() ?? 0,
      isPlaying: () => playerRef.current?.isPlaying() ?? false,
      pause: () => {
        playerRef.current?.pause();
      },
      play: () => {
        playerRef.current?.play();
      },
      seekTo: (frame: number) => {
        const clamped = Math.max(0, Math.min(durationInFrames - 1, Math.round(frame)));
        playerRef.current?.seekTo(clamped);
      },
      toggle: () => {
        playerRef.current?.toggle();
      },
    }),
    [durationInFrames],
  );

  // The player reads `initiallyMuted` only once.
  useEffect(() => {
    if (muted) {
      playerRef.current?.mute();
    } else {
      playerRef.current?.unmute();
    }
  }, [muted]);

  useEffect(() => {
    const player = playerRef.current;
    if (!player) {
      return;
    }

    const handleFrameUpdate: CallbackListener<"frameupdate"> = (event) => {
      onFrameChange?.(event.detail.frame);
    };
    const handleSeeked: CallbackListener<"seeked"> = (event) => {
      onFrameChange?.(event.detail.frame);
    };
    const handlePlay: CallbackListener<"play"> = () => {
      onPlayStateChange?.(true);
    };
    const handlePause: CallbackListener<"pause"> = () => {
      onPlayStateChange?.(false);
    };
    const handleEnded: CallbackListener<"ended"> = () => {
      onPlayStateChange?.(false);
      onEnded?.();
    };
    const handleError: CallbackListener<"error"> = (event) => {
      onError?.(event.detail.error);
    };

    player.addEventListener("frameupdate", handleFrameUpdate);
    player.addEventListener("seeked", handleSeeked);
    player.addEventListener("play", handlePlay);
    player.addEventListener("pause", handlePause);
    player.addEventListener("ended", handleEnded);
    player.addEventListener("error", handleError);

    return () => {
      player.removeEventListener("frameupdate", handleFrameUpdate);
      player.removeEventListener("seeked", handleSeeked);
      player.removeEventListener("play", handlePlay);
      player.removeEventListener("pause", handlePause);
      player.removeEventListener("ended", handleEnded);
      player.removeEventListener("error", handleError);
    };
  }, [onEnded, onError, onFrameChange, onPlayStateChange]);

  // A film that opens from black would look empty until somebody plays it.
  const opening = Math.min(cut.fadeInFrames ?? 0, durationInFrames - 1);
  const renderPoster = useCallback(
    () => (
      <Thumbnail
        component={FilmComposition}
        compositionHeight={height}
        compositionWidth={width}
        durationInFrames={durationInFrames}
        fps={fps}
        frameToDisplay={opening}
        inputProps={inputProps}
        style={{ height, width }}
      />
    ),
    [durationInFrames, fps, height, inputProps, opening, width],
  );

  return (
    <Player
      acknowledgeRemotionLicense={true}
      component={FilmComposition}
      compositionHeight={height}
      compositionWidth={width}
      controls={controls}
      durationInFrames={durationInFrames}
      fps={fps}
      initiallyMuted={muted}
      inputProps={inputProps}
      loop={loop}
      posterFillMode="composition-size"
      ref={playerRef}
      renderPoster={renderPoster}
      showPosterWhenUnplayed={(initialFrame ?? 0) < opening}
      style={{
        aspectRatio: `${width} / ${height}`,
        width: "100%",
        ...style,
      }}
      {...(className === undefined ? {} : { className })}
      {...(initialFrame === undefined ? {} : { initialFrame })}
    />
  );
};
