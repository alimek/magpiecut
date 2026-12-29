import { createChange, createSpans, definePrimitive } from "@ui-sdk/core";
import type { Span, SpansDraft } from "@ui-sdk/core";
import { createParts } from "@ui-sdk/react/primitive";
import { useMemo, useRef, useState } from "react";
import type { PointerEvent, ReactNode } from "react";
import { AlertCircleIcon, FilmIcon, LockIcon, ZoomInIcon, ZoomOutIcon } from "../icons.tsx";
import { cx } from "../internal/cx.ts";
import {
  clampZoom,
  computeRulerTicks,
  formatTimecode,
  frameToPixel,
  pixelToFrame,
} from "../rules/timeline.ts";
import { IconButton } from "./button.tsx";

export type TimelineClipKind = "captions" | "video" | "graphics" | "voiceover" | "music";

export interface TimelineTrack {
  readonly id: string;
  readonly label: string;
  readonly kind: TimelineClipKind;
  readonly height?: number;
}

export interface TimelineClip {
  readonly id: string;
  readonly track: string;
  /** Inclusive start frame (whole integer). */
  readonly start: number;
  /** Exclusive end frame (whole integer). */
  readonly end: number;
  readonly label: string;
  readonly kind?: TimelineClipKind;
  readonly highlighted?: boolean;
  readonly locked?: boolean;
  /** Optional normalized bar heights (0..1) for audio waveforms. */
  readonly waveform?: ReadonlyArray<number>;
  /** Optional thumbnail visuals rendered inside video clips. */
  readonly thumbnails?: ReadonlyArray<ReactNode>;
}

export interface TimelineProps {
  readonly tracks: ReadonlyArray<TimelineTrack>;
  readonly clips: ReadonlyArray<TimelineClip>;
  readonly onClipsChange?: (clips: Array<TimelineClip>) => void;
  readonly totalFrames: number;
  readonly fps: number;
  readonly playheadFrame?: number;
  readonly onPlayheadChange?: (frame: number) => void;
  readonly selectedClipId?: string | null;
  readonly onSelectClip?: (id: string | null) => void;
  readonly minClipFrames?: number;
  readonly pixelsPerFrame?: number;
  readonly defaultPixelsPerFrame?: number;
  readonly onPixelsPerFrameChange?: (pixelsPerFrame: number) => void;
  readonly allowOverlap?: boolean;
  readonly loading?: boolean;
  readonly error?: string;
  readonly emptyLabel?: string;
  readonly ariaLabel?: string;
  readonly zoomInLabel?: string;
  readonly zoomOutLabel?: string;
  readonly playheadLabel?: string;
  readonly className?: string;
}

interface InternalClip extends Span {
  readonly label: string;
  readonly kind?: TimelineClipKind;
  readonly highlighted?: boolean;
  readonly locked?: boolean;
  readonly waveform?: ReadonlyArray<number>;
  readonly thumbnails?: ReadonlyArray<ReactNode>;
}

interface TimelinePrimitiveOptions {
  value?: Array<InternalClip>;
  defaultValue?: Array<InternalClip>;
  onValueChange?: (value: Array<InternalClip>) => void;
  totalFrames: number;
  minClipFrames: number;
  trackOrder: ReadonlyArray<string>;
  allowOverlap: boolean;
  fps: number;
}

interface TimelinePrimitiveState {
  value: Array<InternalClip>;
  draft: SpansDraft<InternalClip> | null;
}

const timelinePrimitive = definePrimitive({
  name: "timeline",
  options: {
    value: "value",
    defaultValue: "value",
    onValueChange: "callback",
    totalFrames: "number",
    minClipFrames: "number",
    trackOrder: "value",
    allowOverlap: "boolean",
    fps: "number",
  },
  controlled: ["value"],
  state: (options: TimelinePrimitiveOptions): TimelinePrimitiveState => ({
    value: options.value ?? options.defaultValue ?? [],
    draft: null,
  }),
  sync: (options) => (options.value === undefined ? {} : { value: options.value }),
  api: (context) => {
    const change = createChange(context);
    const spans = createSpans<TimelinePrimitiveState, InternalClip>(context, {
      key: "value",
      draft: "draft",
      set: (value, details) => change("value", value, details),
      axis: "x",
      min: () => 0,
      max: () => context.options().totalFrames,
      step: () => 1,
      minSize: () => Math.max(1, context.options().minClipFrames),
      tracks: () => [...context.options().trackOrder],
      overlap: context.options().allowOverlap,
      disabled: (clip) => Boolean(clip.locked),
      label: (clip) => {
        const fps = context.options().fps;
        return `${clip.label}, ${formatTimecode(clip.start, fps, true)} to ${formatTimecode(clip.end, fps, true)}`;
      },
    });
    return { spans };
  },
  slots: (slot) => ({
    root: slot({
      state: (state) => state,
      attrs: () => ({}),
    }),
    track: slot<{ value: string }>({
      props: { value: "string" },
      attrs: () => ({
        role: "group",
      }),
      bind: (el, { api, key }) => api.spans.bindTrack(el, key),
    }),
    clip: slot<{ value: string }>({
      props: { value: "string" },
      attrs: (state, { api, key }) => {
        const clip = api.spans.spans(state).find((item) => item.id === key);
        return {
          tabindex: "0",
          role: "button",
          ...api.spans.spanAttrs(state, key),
          style: clip ? api.spans.spanStyle(clip) : undefined,
        };
      },
      on: {
        pointerdown: (event, { api, key }) => api.spans.spanPointerdown(event, key),
        keydown: (event, { api, key }) => api.spans.keydown(event, key),
      },
      bind: (el, { api, key }) => api.spans.bindSpan(el, key),
    }),
  }),
});

const TimelineParts = createParts(timelinePrimitive, {
  root: "div",
  track: "div",
  clip: "div",
});

function defaultTrackHeight(kind: TimelineClipKind): number {
  if (kind === "video") {
    return 58;
  }
  if (kind === "voiceover" || kind === "music") {
    return 42;
  }
  return 34;
}

export function Timeline({
  tracks,
  clips,
  onClipsChange,
  totalFrames,
  fps,
  playheadFrame = 0,
  onPlayheadChange,
  selectedClipId = null,
  onSelectClip,
  minClipFrames = 5,
  pixelsPerFrame: controlledPpf,
  defaultPixelsPerFrame = 0.65,
  onPixelsPerFrameChange,
  allowOverlap = false,
  loading = false,
  error,
  emptyLabel = "No clips on the timeline yet.",
  ariaLabel = "Timeline",
  zoomInLabel = "Zoom in timeline",
  zoomOutLabel = "Zoom out timeline",
  playheadLabel = "Playhead position",
  className,
}: TimelineProps) {
  const [uncontrolledPpf, setUncontrolledPpf] = useState(defaultPixelsPerFrame);
  const ppf = controlledPpf ?? uncontrolledPpf;
  const rulerRef = useRef<HTMLDivElement | null>(null);
  const scrubbingRef = useRef(false);

  const trackOrder = useMemo(() => tracks.map((track) => track.id), [tracks]);
  const canvasWidth = Math.max(640, Math.ceil(frameToPixel(totalFrames, ppf)));
  const ticks = useMemo(() => computeRulerTicks(totalFrames, fps, ppf), [totalFrames, fps, ppf]);

  const setZoom = (next: number) => {
    const clamped = clampZoom(next);
    if (controlledPpf === undefined) {
      setUncontrolledPpf(clamped);
    }
    onPixelsPerFrameChange?.(clamped);
  };

  const updatePlayheadFromClientX = (clientX: number) => {
    const ruler = rulerRef.current;
    if (!ruler) {
      return;
    }
    const rect = ruler.getBoundingClientRect();
    const x = clientX - rect.left;
    const nextFrame = pixelToFrame(x, ppf, 0, totalFrames);
    onPlayheadChange?.(nextFrame);
  };

  const handleRulerPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    scrubbingRef.current = true;
    updatePlayheadFromClientX(event.clientX);
  };

  const handleRulerPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!scrubbingRef.current) {
      return;
    }
    updatePlayheadFromClientX(event.clientX);
  };

  const handleRulerPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (!scrubbingRef.current) {
      return;
    }
    scrubbingRef.current = false;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  if (loading) {
    return (
      <div className={cx("mc-timeline", className)} aria-busy="true" aria-label={ariaLabel}>
        <div className="mc-timeline-toolbar">
          <div className="mc-skeleton" style={{ width: 120, height: 14 }} />
          <div className="mc-skeleton" style={{ width: 72, height: 24 }} />
        </div>
        <div
          style={{
            padding: "var(--mc-space-4)",
            display: "flex",
            flexDirection: "column",
            gap: 10,
          }}
        >
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="mc-skeleton" style={{ height: 34, width: "100%" }} />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className={cx("mc-state-box", className)} data-tone="error" role="alert">
        <AlertCircleIcon size={20} />
        <p className="mc-state-title">{error}</p>
      </div>
    );
  }

  if (tracks.length === 0) {
    return (
      <div className={cx("mc-state-box", className)} role="status">
        <FilmIcon size={20} />
        <p className="mc-state-title">{emptyLabel}</p>
      </div>
    );
  }

  const playheadPercent = totalFrames > 0 ? (playheadFrame / totalFrames) * 100 : 0;

  return (
    <TimelineParts.Root
      value={[...clips]}
      onValueChange={(next) => {
        onClipsChange?.(
          next.map((item) => ({
            ...item,
            start: Math.round(item.start),
            end: Math.round(item.end),
          })),
        );
      }}
      totalFrames={totalFrames}
      minClipFrames={minClipFrames}
      trackOrder={trackOrder}
      allowOverlap={allowOverlap}
      fps={fps}
      className={cx("mc-timeline", className)}
      aria-label={ariaLabel}
    >
      {(state) => {
        const liveClips = state.draft ? state.draft.spans : state.value;
        const activeDraftClip = state.draft
          ? liveClips.find((c) => c.id === state.draft?.id)
          : undefined;

        return (
          <>
            <div className="mc-timeline-toolbar">
              <div className="mc-timeline-readout" aria-label={playheadLabel}>
                <span>{formatTimecode(playheadFrame, fps, true)}</span>
                <span className="mc-timeline-readout-muted">
                  / {formatTimecode(totalFrames, fps, true)}
                </span>
                <span className="mc-timeline-readout-muted">
                  ({playheadFrame}f · {fps} fps)
                </span>
                {activeDraftClip ? (
                  <span style={{ color: "var(--mc-accent-change-text)" }}>
                    {activeDraftClip.label}: {activeDraftClip.start}f–{activeDraftClip.end}f (
                    {activeDraftClip.end - activeDraftClip.start}f)
                  </span>
                ) : null}
              </div>

              <div className="mc-timeline-zoom">
                <IconButton
                  icon={<ZoomOutIcon size={14} />}
                  label={zoomOutLabel}
                  size="sm"
                  variant="ghost"
                  onClick={() => setZoom(ppf * 0.75)}
                />
                <span
                  className="mc-timeline-readout-muted"
                  style={{ fontSize: "var(--mc-text-xs)", minWidth: 40, textAlign: "center" }}
                >
                  {Math.round(ppf * 100)}%
                </span>
                <IconButton
                  icon={<ZoomInIcon size={14} />}
                  label={zoomInLabel}
                  size="sm"
                  variant="ghost"
                  onClick={() => setZoom(ppf * 1.35)}
                />
              </div>
            </div>

            <div className="mc-timeline-body">
              <div className="mc-timeline-labels">
                <div className="mc-timeline-corner" />
                {tracks.map((track) => (
                  <div
                    key={track.id}
                    className="mc-timeline-track-label"
                    style={{ height: track.height ?? defaultTrackHeight(track.kind) }}
                  >
                    {track.label}
                  </div>
                ))}
              </div>

              <div className="mc-timeline-scroll">
                <div className="mc-timeline-canvas" style={{ width: canvasWidth }}>
                  <div
                    ref={rulerRef}
                    role="slider"
                    tabIndex={0}
                    aria-label={playheadLabel}
                    aria-valuemin={0}
                    aria-valuemax={totalFrames}
                    aria-valuenow={playheadFrame}
                    aria-valuetext={formatTimecode(playheadFrame, fps, true)}
                    className="mc-timeline-ruler"
                    onPointerDown={handleRulerPointerDown}
                    onPointerMove={handleRulerPointerMove}
                    onPointerUp={handleRulerPointerUp}
                    onKeyDown={(event) => {
                      const step = event.shiftKey ? fps : 1;
                      if (event.key === "ArrowLeft") {
                        event.preventDefault();
                        onPlayheadChange?.(Math.max(0, playheadFrame - step));
                      } else if (event.key === "ArrowRight") {
                        event.preventDefault();
                        onPlayheadChange?.(Math.min(totalFrames, playheadFrame + step));
                      } else if (event.key === "Home") {
                        event.preventDefault();
                        onPlayheadChange?.(0);
                      } else if (event.key === "End") {
                        event.preventDefault();
                        onPlayheadChange?.(totalFrames);
                      }
                    }}
                  >
                    {ticks.map((tick) => (
                      <div
                        key={tick.frame}
                        data-minor={tick.minor ? "true" : undefined}
                        className="mc-timeline-tick"
                        style={{ left: `${frameToPixel(tick.frame, ppf)}px` }}
                      >
                        {tick.label}
                      </div>
                    ))}
                  </div>

                  {tracks.map((track) => {
                    const trackClips = liveClips.filter((clip) => clip.track === track.id);
                    return (
                      <TimelineParts.Track
                        key={track.id}
                        value={track.id}
                        aria-label={track.label}
                        className="mc-timeline-track"
                        style={{ height: track.height ?? defaultTrackHeight(track.kind) }}
                      >
                        {trackClips.map((clip) => {
                          const kind = clip.kind ?? track.kind;
                          const isSelected = selectedClipId === clip.id;
                          return (
                            <TimelineParts.Clip
                              key={clip.id}
                              value={clip.id}
                              aria-label={`${clip.label}, ${track.label}, ${formatTimecode(clip.start, fps, true)} to ${formatTimecode(clip.end, fps, true)}`}
                              aria-pressed={isSelected}
                              data-kind={kind}
                              data-selected={isSelected ? "true" : undefined}
                              data-highlighted={clip.highlighted ? "true" : undefined}
                              data-locked={clip.locked ? "true" : undefined}
                              onClick={(event) => {
                                event.stopPropagation();
                                onSelectClip?.(clip.id);
                              }}
                              onFocus={() => onSelectClip?.(clip.id)}
                              className="mc-timeline-clip"
                            >
                              {!clip.locked ? (
                                <span
                                  data-span-edge="start"
                                  className="mc-timeline-handle"
                                  aria-hidden="true"
                                />
                              ) : null}

                              {clip.thumbnails && clip.thumbnails.length > 0 ? (
                                <div className="mc-timeline-clip-filmstrip" aria-hidden="true">
                                  {clip.thumbnails.map((thumb, idx) => (
                                    <div key={idx} style={{ flex: 1, minWidth: 0 }}>
                                      {thumb}
                                    </div>
                                  ))}
                                </div>
                              ) : null}

                              {clip.waveform && clip.waveform.length > 0 ? (
                                <div className="mc-timeline-clip-wave" aria-hidden="true">
                                  {clip.waveform.map((amp, idx) => (
                                    <span
                                      key={idx}
                                      className="mc-timeline-wave-bar"
                                      style={{ height: `${Math.max(12, Math.round(amp * 76))}%` }}
                                    />
                                  ))}
                                </div>
                              ) : null}

                              <span className="mc-timeline-clip-label">
                                {clip.locked ? (
                                  <LockIcon size={10} className="mc-inline-lock" />
                                ) : null}{" "}
                                {clip.label}
                              </span>

                              {!clip.locked ? (
                                <span
                                  data-span-edge="end"
                                  className="mc-timeline-handle"
                                  aria-hidden="true"
                                />
                              ) : null}
                            </TimelineParts.Clip>
                          );
                        })}
                      </TimelineParts.Track>
                    );
                  })}

                  <div
                    className="mc-timeline-playhead"
                    style={{ left: `${playheadPercent}%` }}
                    aria-hidden="true"
                  >
                    <div className="mc-timeline-playhead-head" />
                  </div>
                </div>
              </div>
            </div>
          </>
        );
      }}
    </TimelineParts.Root>
  );
}
