import { createChange, createSpans, definePrimitive } from "@ui-sdk/core";
import type { Span, SpansDraft } from "@ui-sdk/core";
import { createParts } from "@ui-sdk/react/primitive";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent, ReactNode } from "react";
import {
  AlertCircleIcon,
  AlertTriangleIcon,
  FilmIcon,
  LockIcon,
  ZoomInIcon,
  ZoomOutIcon,
} from "../icons.tsx";
import { cx } from "../internal/cx.ts";
import {
  clampZoom,
  clipsToDraw,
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
  readonly warning?: boolean;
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

const TRACK_HEIGHT_BY_KIND: Record<TimelineClipKind, string> = {
  captions: "h-track-compact",
  graphics: "h-track-compact",
  voiceover: "h-track-audio",
  music: "h-track-audio",
  video: "h-track-video",
};

const CLIP_TONE_BY_KIND: Record<TimelineClipKind, string> = {
  captions: "bg-track-captions text-track-captions-ink",
  video: "bg-track-video text-track-video-ink",
  graphics: "bg-track-graphics text-track-graphics-ink",
  voiceover: "bg-track-voice text-track-voice-ink",
  music: "bg-track-music text-track-music-ink",
};

const WAVE_COLOR_BY_KIND: Record<TimelineClipKind, string> = {
  captions: "bg-current",
  video: "bg-current",
  graphics: "bg-current",
  voiceover: "bg-track-voice-wave",
  music: "bg-track-music-wave",
};

interface InternalClip extends Span {
  readonly label: string;
  readonly kind?: TimelineClipKind;
  readonly highlighted?: boolean;
  readonly warning?: boolean;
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

/**
 * Resample waveform amplitudes so bars stay thin and dense (~3px pitch)
 * regardless of clip width.
 */
function sampleDenseWaveform(source: ReadonlyArray<number>, widthPx: number): Array<number> {
  if (source.length === 0) {
    return [];
  }
  const barCount = Math.max(12, Math.min(400, Math.ceil(widthPx / 3)));
  const out: Array<number> = [];
  for (let i = 0; i < barCount; i += 1) {
    const pos = (i / Math.max(1, barCount - 1)) * (source.length - 1);
    const low = Math.floor(pos);
    const high = Math.min(source.length - 1, low + 1);
    const frac = pos - low;
    const a = source[low] ?? 0.3;
    const b = source[high] ?? a;
    out.push(a + (b - a) * frac);
  }
  return out;
}

interface TimelineClipItemProps {
  readonly clip: InternalClip;
  readonly trackLabel: string;
  readonly trackKind: TimelineClipKind;
  readonly fps: number;
  readonly pixelsPerFrame: number;
  readonly isSelected: boolean;
  readonly onSelectClip?: (id: string | null) => void;
}

const TimelineClipItem = memo(function TimelineClipItem({
  clip,
  trackLabel,
  trackKind,
  fps,
  pixelsPerFrame,
  isSelected,
  onSelectClip,
}: TimelineClipItemProps) {
  const kind = clip.kind ?? trackKind;
  const clipWidthPx = frameToPixel(clip.end - clip.start, pixelsPerFrame);
  const denseWave = useMemo(
    () => (clip.waveform ? sampleDenseWaveform(clip.waveform, clipWidthPx) : []),
    [clip.waveform, clipWidthPx],
  );
  const accessibleLabel = `${clip.label}, ${trackLabel}, ${formatTimecode(clip.start, fps, true)} to ${formatTimecode(clip.end, fps, true)}`;
  const showVisualLabel = kind !== "voiceover";

  return (
    <TimelineParts.Clip
      value={clip.id}
      aria-label={accessibleLabel}
      title={clip.label}
      aria-pressed={isSelected}
      onClick={(event) => {
        event.stopPropagation();
        onSelectClip?.(clip.id);
      }}
      onFocus={() => onSelectClip?.(clip.id)}
      className={cx(
        "group/clip absolute inset-y-1 flex flex-col justify-between overflow-hidden rounded-sm border transition-colors duration-100 outline-none focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus data-dragging:z-10 data-dragging:cursor-grabbing data-dragging:shadow-sm data-resizing:z-10 data-resizing:cursor-grabbing data-resizing:shadow-sm motion-reduce:transition-none",
        CLIP_TONE_BY_KIND[kind],
        clip.locked ? "cursor-not-allowed opacity-80" : "cursor-grab",
        clip.warning
          ? "border-warning ring-1 ring-warning"
          : clip.highlighted
            ? "border-change ring-1 ring-change-ring"
            : isSelected
              ? "border-primary ring-1 ring-primary"
              : "border-border hover:border-border-strong",
      )}
    >
      {!clip.locked ? (
        <span
          data-span-edge="start"
          className="absolute inset-y-0 left-0 z-10 flex w-2 cursor-ew-resize items-center justify-center"
          aria-hidden="true"
        >
          <span className="h-3/5 w-0.5 rounded-full bg-transparent transition-colors duration-100 group-hover/clip:bg-ink/60 group-focus-visible/clip:bg-ink/60 motion-reduce:transition-none" />
        </span>
      ) : null}

      {clip.thumbnails && clip.thumbnails.length > 0 ? (
        <div className="flex min-h-0 flex-1 overflow-hidden" aria-hidden="true">
          {clip.thumbnails.map((thumb, idx) => (
            <div key={idx} className="min-w-0 flex-1">
              {thumb}
            </div>
          ))}
        </div>
      ) : null}

      {denseWave.length > 0 ? (
        <div
          className={cx(
            "pointer-events-none absolute inset-x-1.5 flex items-center justify-between gap-px overflow-hidden",
            kind === "music" ? "top-4 bottom-0.5" : "inset-y-1",
          )}
          aria-hidden="true"
        >
          {denseWave.map((amp, idx) => (
            <span
              key={idx}
              className={cx("w-0.5 shrink-0 rounded-full opacity-85", WAVE_COLOR_BY_KIND[kind])}
              style={{ height: `${Math.max(14, Math.round(amp * 82))}%` }}
            />
          ))}
        </div>
      ) : null}

      {clip.warning ? (
        <span
          className="pointer-events-none absolute top-1 right-1 z-10 inline-flex size-4 items-center justify-center rounded-xs bg-warning text-inverse"
          aria-hidden="true"
        >
          <AlertTriangleIcon size={11} />
        </span>
      ) : null}

      {showVisualLabel ? (
        <span
          className={cx(
            "relative z-1 truncate px-1.5 py-0.5 text-xs font-medium",
            kind === "video" && "bg-track-video-bar",
          )}
        >
          {clip.locked ? <LockIcon size={10} className="mr-1 inline-block align-middle" /> : null}
          {clip.label}
        </span>
      ) : null}

      {!clip.locked ? (
        <span
          data-span-edge="end"
          className="absolute inset-y-0 right-0 z-10 flex w-2 cursor-ew-resize items-center justify-center"
          aria-hidden="true"
        >
          <span className="h-3/5 w-0.5 rounded-full bg-transparent transition-colors duration-100 group-hover/clip:bg-ink/60 group-focus-visible/clip:bg-ink/60 motion-reduce:transition-none" />
        </span>
      ) : null}
    </TimelineParts.Clip>
  );
});

interface DraftSummary {
  readonly label: string;
  readonly start: number;
  readonly end: number;
}

/** Scrolling draws the next clips in steps of this width, not on every pixel. */
const SLICE_WIDTH = 600;

/** The frames on screen and a slice around them. A long film only draws the clips in there. */
function useFramesInView(pixelsPerFrame: number) {
  const [slices, setSlices] = useState({ first: 0, last: 2 });
  const scrollerRef = useCallback((scroller: HTMLDivElement | null) => {
    if (!scroller) {
      return;
    }
    const update = () => {
      const { clientWidth, scrollLeft } = scroller;
      const first = Math.floor(scrollLeft / SLICE_WIDTH) - 1;
      const last = Math.ceil((scrollLeft + clientWidth) / SLICE_WIDTH) + 1;
      setSlices((shown) =>
        shown.first === first && shown.last === last ? shown : { first, last },
      );
    };
    const observer = new ResizeObserver(update);
    observer.observe(scroller);
    scroller.addEventListener("scroll", update, { passive: true });
    return () => {
      observer.disconnect();
      scroller.removeEventListener("scroll", update);
    };
  }, []);
  return {
    firstFrame: (slices.first * SLICE_WIDTH) / pixelsPerFrame,
    lastFrame: (slices.last * SLICE_WIDTH) / pixelsPerFrame,
    scrollerRef,
  };
}

interface TimelineTracksLayerProps {
  readonly firstFrame: number;
  readonly lastFrame: number;
  readonly tracks: ReadonlyArray<TimelineTrack>;
  readonly clips: ReadonlyArray<TimelineClip>;
  readonly onClipsChange?: (clips: Array<TimelineClip>) => void;
  readonly totalFrames: number;
  readonly fps: number;
  readonly pixelsPerFrame: number;
  readonly stageWidth: number;
  readonly selectedClipId: string | null;
  readonly onSelectClip?: (id: string | null) => void;
  readonly minClipFrames: number;
  readonly allowOverlap: boolean;
  readonly onDraftChange: (draft: DraftSummary | null) => void;
}

function DraftObserver({
  draft,
  onDraftChange,
}: {
  readonly draft: DraftSummary | null;
  readonly onDraftChange: (draft: DraftSummary | null) => void;
}) {
  useEffect(() => {
    onDraftChange(draft);
  }, [draft?.label, draft?.start, draft?.end, onDraftChange, draft]);
  return null;
}

/**
 * Memoized tracks & clips subtree. Does not receive playheadFrame so scrubbing
 * or playback never re-renders clips or their thumbnails.
 */
const TimelineTracksLayer = memo(function TimelineTracksLayer({
  firstFrame,
  lastFrame,
  tracks,
  clips,
  onClipsChange,
  totalFrames,
  fps,
  pixelsPerFrame,
  stageWidth,
  selectedClipId,
  onSelectClip,
  minClipFrames,
  allowOverlap,
  onDraftChange,
}: TimelineTracksLayerProps) {
  const trackOrder = useMemo(() => tracks.map((track) => track.id), [tracks]);
  const stableClips = useMemo(() => [...clips], [clips]);
  const handleValueChange = useCallback(
    (next: Array<InternalClip>) => {
      onClipsChange?.(
        next.map((item) => ({
          ...item,
          start: Math.round(item.start),
          end: Math.round(item.end),
        })),
      );
    },
    [onClipsChange],
  );

  return (
    <TimelineParts.Root
      value={stableClips}
      onValueChange={handleValueChange}
      totalFrames={totalFrames}
      minClipFrames={minClipFrames}
      trackOrder={trackOrder}
      allowOverlap={allowOverlap}
      fps={fps}
    >
      {(state) => {
        const liveClips = state.draft ? state.draft.spans : state.value;
        const activeDraftClip = state.draft
          ? liveClips.find((clip) => clip.id === state.draft?.id)
          : undefined;
        const draftSummary: DraftSummary | null = activeDraftClip
          ? {
              label: activeDraftClip.label,
              start: activeDraftClip.start,
              end: activeDraftClip.end,
            }
          : null;

        return (
          <>
            <DraftObserver draft={draftSummary} onDraftChange={onDraftChange} />
            {tracks.map((track, idx) => {
              const trackClips = clipsToDraw(
                liveClips.filter((clip) => clip.track === track.id),
                firstFrame,
                lastFrame,
                [selectedClipId, state.draft?.id],
              );
              return (
                <div
                  key={track.id}
                  className={cx(
                    "relative min-w-full border-b border-border-subtle",
                    idx % 2 === 1 ? "bg-lane-alt" : "bg-lane",
                  )}
                >
                  <TimelineParts.Track
                    value={track.id}
                    aria-label={track.label}
                    className={cx(
                      "relative touch-none select-none",
                      TRACK_HEIGHT_BY_KIND[track.kind],
                    )}
                    style={{
                      width: `${stageWidth}px`,
                      ...(track.height !== undefined ? { height: `${track.height}px` } : null),
                    }}
                  >
                    {trackClips.map((clip) => (
                      <TimelineClipItem
                        key={clip.id}
                        clip={clip}
                        trackLabel={track.label}
                        trackKind={track.kind}
                        fps={fps}
                        pixelsPerFrame={pixelsPerFrame}
                        isSelected={selectedClipId === clip.id}
                        {...(onSelectClip !== undefined ? { onSelectClip } : null)}
                      />
                    ))}
                  </TimelineParts.Track>
                </div>
              );
            })}
          </>
        );
      }}
    </TimelineParts.Root>
  );
});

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
  const [draftSummary, setDraftSummary] = useState<DraftSummary | null>(null);
  const ppf = controlledPpf ?? uncontrolledPpf;
  const rulerRef = useRef<HTMLDivElement | null>(null);
  const scrubbingRef = useRef(false);

  // Exact film width in pixels so clips, ruler ticks, playhead and scrubbing share one scale.
  const stageWidth = Math.max(1, Math.round(frameToPixel(totalFrames, ppf)));
  const { firstFrame, lastFrame, scrollerRef } = useFramesInView(ppf);
  const ticks = useMemo(
    () =>
      computeRulerTicks(totalFrames, fps, ppf).filter(
        ({ frame }) => frame >= firstFrame && frame <= lastFrame,
      ),
    [totalFrames, fps, ppf, firstFrame, lastFrame],
  );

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
      <div
        className={cx(
          "flex flex-col overflow-hidden rounded-lg border border-border-subtle bg-sidebar select-none",
          className,
        )}
        aria-busy="true"
        aria-label={ariaLabel}
      >
        <div className="flex items-center justify-between gap-3 border-b border-border-subtle bg-panel px-3 py-2">
          <div className="h-3.5 w-32 animate-pulse rounded-sm bg-skeleton motion-reduce:animate-none" />
          <div className="h-6 w-20 animate-pulse rounded-sm bg-skeleton motion-reduce:animate-none" />
        </div>
        <div className="flex flex-col gap-2.5 p-4">
          {Array.from({ length: 4 }, (_, index) => (
            <div
              key={index}
              className="h-track-compact w-full animate-pulse rounded-sm bg-skeleton motion-reduce:animate-none"
            />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div
        className={cx(
          "flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-danger bg-panel px-4 py-8 text-center text-danger-ink",
          className,
        )}
        role="alert"
      >
        <AlertCircleIcon size={20} />
        <p className="m-0 text-base font-medium text-ink">{error}</p>
      </div>
    );
  }

  if (tracks.length === 0) {
    return (
      <div
        className={cx(
          "flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-panel px-4 py-8 text-center text-secondary",
          className,
        )}
        role="status"
      >
        <FilmIcon size={20} />
        <p className="m-0 text-base font-medium text-ink">{emptyLabel}</p>
      </div>
    );
  }

  const playheadX = frameToPixel(Math.min(totalFrames, Math.max(0, playheadFrame)), ppf);

  return (
    <div
      className={cx(
        "flex flex-col overflow-hidden rounded-lg border border-border-subtle bg-sidebar select-none",
        className,
      )}
      aria-label={ariaLabel}
    >
      <div className="flex items-center justify-between gap-3 border-b border-border-subtle bg-panel px-3 py-2">
        <div
          className="inline-flex items-center gap-2 font-mono text-sm text-ink tabular-nums"
          aria-label={playheadLabel}
        >
          <span>{formatTimecode(playheadFrame, fps, true)}</span>
          <span className="text-muted">/ {formatTimecode(totalFrames, fps, true)}</span>
          <span className="text-muted">
            ({playheadFrame}f · {fps} fps)
          </span>
          {draftSummary ? (
            <span className="text-change-text">
              {draftSummary.label}: {draftSummary.start}f–{draftSummary.end}f (
              {draftSummary.end - draftSummary.start}f)
            </span>
          ) : null}
        </div>

        <div className="inline-flex items-center gap-1">
          <IconButton
            icon={<ZoomOutIcon size={14} />}
            label={zoomOutLabel}
            size="sm"
            variant="ghost"
            onClick={() => setZoom(ppf * 0.75)}
          />
          <span className="min-w-control-lg text-center font-mono text-xs text-muted tabular-nums">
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

      <div className="flex">
        <div className="flex w-track-label shrink-0 flex-col border-r border-border-subtle bg-sidebar">
          <div className="h-ruler border-b border-border-subtle" />
          {tracks.map((track) => (
            <div
              key={track.id}
              className={cx(
                "flex items-center border-b border-border-subtle px-3 text-xs font-medium text-secondary",
                TRACK_HEIGHT_BY_KIND[track.kind],
              )}
              style={track.height !== undefined ? { height: `${track.height}px` } : undefined}
            >
              {track.label}
            </div>
          ))}
        </div>

        <div
          ref={scrollerRef}
          className="relative min-w-0 flex-1 overflow-x-auto overflow-y-hidden bg-lane"
        >
          <div className="relative min-w-full bg-lane" style={{ width: `${stageWidth}px` }}>
            <div className="relative h-ruler min-w-full border-b border-border-subtle bg-sidebar">
              <div
                ref={rulerRef}
                role="slider"
                tabIndex={0}
                aria-label={playheadLabel}
                aria-valuemin={0}
                aria-valuemax={totalFrames}
                aria-valuenow={playheadFrame}
                aria-valuetext={formatTimecode(playheadFrame, fps, true)}
                className="relative h-ruler cursor-ew-resize touch-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus"
                style={{ width: `${stageWidth}px` }}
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
                    className={cx(
                      "pointer-events-none absolute bottom-0 flex items-center border-l pl-1 font-mono text-xs whitespace-nowrap text-muted tabular-nums",
                      tick.minor ? "top-4 border-border-subtle" : "top-0 border-border",
                    )}
                    style={{ left: `${frameToPixel(tick.frame, ppf)}px` }}
                  >
                    {tick.label}
                  </div>
                ))}
              </div>
            </div>

            <TimelineTracksLayer
              firstFrame={firstFrame}
              lastFrame={lastFrame}
              tracks={tracks}
              clips={clips}
              {...(onClipsChange !== undefined ? { onClipsChange } : null)}
              totalFrames={totalFrames}
              fps={fps}
              pixelsPerFrame={ppf}
              stageWidth={stageWidth}
              selectedClipId={selectedClipId}
              {...(onSelectClip !== undefined ? { onSelectClip } : null)}
              minClipFrames={minClipFrames}
              allowOverlap={allowOverlap}
              onDraftChange={setDraftSummary}
            />

            <div
              className="pointer-events-none absolute inset-y-0 left-0 z-20 w-0.5 bg-change will-change-transform"
              style={{ transform: `translateX(${playheadX - 1}px)` }}
              aria-hidden="true"
            >
              <div
                className="absolute top-0 left-1/2 h-playhead-h w-playhead-w -translate-x-1/2 rounded-t-xs bg-change"
                style={{ clipPath: "polygon(0 0, 100% 0, 100% 62%, 50% 100%, 0 62%)" }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
