import {
  announce,
  bindDrag,
  bindDragPreview,
  createAutoScroll,
  createChange,
  createFocusRecovery,
  createReorder,
  createSpans,
  definePrimitive,
  dragThreshold,
  spansMessage,
} from "@ui-sdk/core";
import type { DragPreview, ReorderDraft, Span, SpansDraft } from "@ui-sdk/core";
import { createParts } from "@ui-sdk/react/primitive";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent, ReactNode } from "react";
import {
  AlertCircleIcon,
  AlertTriangleIcon,
  FilmIcon,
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
import { Button, IconButton } from "./button.tsx";
import { TimelineClipMarkers } from "./timeline-markers.tsx";
import type { TimelineMarkers } from "./timeline-markers.tsx";

export type TimelineClipKind = "captions" | "video" | "graphics" | "voiceover" | "music";

export interface TimelineTrack {
  readonly id: string;
  readonly label: string;
  readonly kind: TimelineClipKind;
  readonly onActivate?: () => void;
  readonly height?: number;
}

export interface TimelineClip extends TimelineMarkers {
  readonly id: string;
  readonly track: string;
  /** Inclusive start frame (whole integer). */
  readonly start: number;
  /** Exclusive end frame (whole integer). */
  readonly end: number;
  readonly label: string;
  readonly kind?: TimelineClipKind;
  readonly highlighted?: boolean;
  /** Outlined without being selected, to point at several clips at once. */
  readonly marked?: boolean;
  readonly warning?: boolean;
  readonly locked?: boolean;
  /** Optional normalized bar heights (0..1) for audio waveforms. */
  readonly waveform?: ReadonlyArray<number>;
  /** Optional thumbnail visuals rendered inside video clips. */
  readonly thumbnails?: ReadonlyArray<ReactNode>;
}

type SequenceEdit =
  | { action: "move"; id: string; index: number }
  | { action: "trim"; id: string; start: number; end: number }
  | { action: "remove"; id: string };

type PositionMessage = (label: string, position: number, total: number) => string;

interface TimelineSequence {
  readonly track: string;
  /** Resolves to true only once the owner has saved the edit. */
  readonly onEdit: (edit: SequenceEdit) => Promise<boolean>;
  readonly messages: {
    readonly instructions: string;
    readonly grab: PositionMessage;
    readonly position: PositionMessage;
    readonly moved: PositionMessage;
    readonly canceled: (label: string) => string;
    readonly removed: (label: string) => string;
    readonly trimmed: (label: string, duration: string) => string;
  };
}

export interface TimelineProps {
  /** A continuous track where moving inserts between clips and closes the old gap. */
  readonly sequence?: TimelineSequence;
  readonly fitLabel?: string;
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

interface InternalClip extends Span, TimelineMarkers {
  readonly label: string;
  readonly kind?: TimelineClipKind;
  readonly highlighted?: boolean;
  readonly marked?: boolean;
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
  sequence?: TimelineSequence;
  order: Array<string>;
  allowOverlap: boolean;
  fps: number;
}

interface TimelinePrimitiveState {
  value: Array<InternalClip>;
  draft: SpansDraft<InternalClip> | null;
  order: Array<string>;
  moving: ReorderDraft | null;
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
    order: "value",
    sequence: "value",
    allowOverlap: "boolean",
    fps: "number",
  },
  controlled: ["value"],
  state: (options: TimelinePrimitiveOptions): TimelinePrimitiveState => ({
    value: options.value ?? options.defaultValue ?? [],
    draft: null,
    order: options.order,
    moving: null,
  }),
  sync: (options) => ({ order: options.order, ...(options.value && { value: options.value }) }),
  api: (context) => {
    const change = createChange(context);
    const clipFor = (id: string) => context.store.get().value.find((clip) => clip.id === id);
    let saving = false;
    const save = (edit: SequenceEdit, message: string) => {
      const sequence = context.options().sequence;
      if (!sequence || saving) {
        return false;
      }
      saving = true;
      void sequence
        .onEdit(edit)
        .then((saved) => {
          if (saved) {
            announce(message);
          }
        })
        .finally(() => {
          saving = false;
        });
      return true;
    };
    const spans = createSpans<TimelinePrimitiveState, InternalClip>(context, {
      key: "value",
      draft: "draft",
      set: (value, details) => {
        const { sequence, fps } = context.options();
        const { id, action } = details;
        const clip = clipFor(id);
        if (!sequence || !clip || clip.track !== sequence.track) {
          return change("value", value, details);
        }
        if (action === "delete") {
          save({ action: "remove", id }, sequence.messages.removed(clip.label));
        }
        const next = value.find((item) => item.id === id);
        if (action === "resize" && next) {
          const { start, end } = next;
          save(
            { action: "trim", id, start, end },
            sequence.messages.trimmed(clip.label, formatTimecode(end - start, fps, true)),
          );
        }
        // Keep the controlled value through confirmation, cancellation or an invalid trim.
        return false;
      },
      message: (message) => {
        const sequence = context.options().sequence;
        return sequence ? sequence.messages.canceled(message.span.label) : spansMessage(message);
      },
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
        return `${clip.label}, ${formatTimecode(clip.start, fps, true)} – ${formatTimecode(clip.end, fps, true)}`;
      },
    });
    const reorder = createReorder(context, {
      slot: "clip",
      key: "order",
      draft: "moving",
      orientation: () => "horizontal",
      label: (id) => clipFor(id)?.label,
      message: ({ type, label, position, total }) => {
        const messages = context.options().sequence?.messages;
        if (!messages || type === "drop") {
          return "";
        }
        if (type === "cancel") {
          return messages.canceled(label);
        }
        return messages[type === "grab" ? "grab" : "position"](label, position, total);
      },
      set: (order) => {
        const id = context.store.get().moving?.key;
        const sequence = context.options().sequence;
        const clip = id && clipFor(id);
        if (!sequence || !clip) {
          return false;
        }
        const index = order.indexOf(clip.id);
        return save(
          { action: "move", id: clip.id, index },
          sequence.messages.moved(clip.label, index + 1, order.length),
        );
      },
    });
    const recovery = createFocusRecovery<{ index: number }>({
      fallback: ({ props }) => {
        const order = context.store.get().order;
        const id = order[props.index] ?? order.at(-1);
        const neighbour = id ? context.element("clip", id) : null;
        neighbour?.scrollIntoView({ block: "nearest", inline: "nearest" });
        return neighbour;
      },
    });

    // createReorder.pointerdown counts mounted elements. Here offscreen clips are
    // virtualized, so hit-test the original frame boundaries, even as neighbours move.
    let stopDrag: (() => void) | undefined;
    context.onDestroy(() => stopDrag?.());
    function pointerdown(event: PointerEvent, id: string, el: HTMLElement) {
      const sequence = context.options().sequence;
      const clip = clipFor(id);
      if (
        !sequence ||
        clip?.track !== sequence.track ||
        [...el.querySelectorAll("[data-span-edge]")].some((edge) =>
          event.composedPath().includes(edge),
        )
      ) {
        spans.spanPointerdown(event, id);
        return;
      }
      if (
        event.button !== 0 ||
        !event.isPrimary ||
        clip.locked ||
        saving ||
        context.store.get().moving
      ) {
        return;
      }
      stopDrag?.();
      const midpoints = context.store
        .get()
        .value.flatMap((item) =>
          item.track === clip.track && item.id !== id ? [(item.start + item.end) / 2] : [],
        )
        .sort((a, b) => a - b);
      let preview: DragPreview | undefined;
      let x = event.clientX;
      let y = event.clientY;
      const place = () => {
        const frame = spans.valueAt(clip.track, x, y);
        const index = midpoints.findIndex((middle) => frame <= middle);
        reorder.moveTo(index < 0 ? midpoints.length : index);
      };
      const scroll = createAutoScroll({ onScroll: place });
      const cleanup = bindDrag(el, event, {
        threshold: dragThreshold,
        cancelOnEscape: true,
        onStart: () => {
          if (!reorder.grab(id)) {
            return false;
          }
          preview = bindDragPreview(el, { x, y });
          preview.el.classList.add("opacity-60");
        },
        onMove: (point) => {
          x = point.x;
          y = point.y;
          preview?.move(x, y);
          scroll.update(x, y);
          place();
        },
        onEnd: (_, canceled) => {
          scroll.stop();
          if (preview) {
            preview.remove();
            if (canceled) {
              reorder.cancel();
            } else {
              reorder.drop();
            }
          }
          stopDrag = undefined;
        },
      });
      stopDrag = () => {
        cleanup();
        scroll.stop();
        preview?.remove();
      };
    }
    function keydown(event: KeyboardEvent, id: string) {
      const clip = clipFor(id);
      const sequence = context.options().sequence;
      if (sequence && clip?.track === sequence.track && !clip.locked) {
        if (saving) {
          return;
        }
        if (reorder.keydown(event, id)) {
          if (event.key !== "Tab") {
            requestAnimationFrame(() => {
              const el = context.element("clip", id);
              if (el === document.activeElement) {
                el?.scrollIntoView({ block: "nearest", inline: "nearest" });
              }
            });
          }
          return;
        }
        if (!event.shiftKey && event.key.startsWith("Arrow")) {
          return;
        }
      }
      spans.keydown(event, id);
    }
    return { spans, reorder, recovery, pointerdown, keydown };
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
    clip: slot<{ value: string; index: number }>({
      props: { value: "string", index: "number" },
      attrs: (state, { api, key }) => ({
        tabindex: "0",
        role: "button",
        ...api.spans.spanAttrs(state, key),
        "data-moving": api.reorder.moving(state, key) ? "" : undefined,
      }),
      on: {
        pointerdown: (event, { api, key, el }) => {
          if (el) {
            api.pointerdown(event, key, el);
          }
        },
        keydown: (event, { api, key }) => api.keydown(event, key),
      },
      bind: (el, part) => {
        const { api, key, props } = part;
        const cleanups = [api.spans.bindSpan(el, key)];
        if (props.index >= 0) {
          cleanups.push(api.reorder.bind(el, part), api.recovery.bind(el, part));
        }
        return () => cleanups.forEach((cleanup) => cleanup());
      },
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
  readonly index: number;
  readonly instructions: string | undefined;
  readonly trackLabel: string;
  readonly trackKind: TimelineClipKind;
  readonly fps: number;
  readonly pixelsPerFrame: number;
  readonly isSelected: boolean;
  readonly onSelectClip?: (id: string | null) => void;
}

const TimelineClipItem = memo(function TimelineClipItem({
  clip,
  index,
  instructions,
  trackLabel,
  trackKind,
  fps,
  pixelsPerFrame,
  isSelected,
  onSelectClip,
}: TimelineClipItemProps) {
  const kind = clip.kind ?? trackKind;
  // spanStyle rounds percentages to two decimals, leaving gaps on long timelines.
  const clipWidthPx = frameToPixel(clip.end - clip.start, pixelsPerFrame);
  const denseWave = useMemo(
    () => (clip.waveform ? sampleDenseWaveform(clip.waveform, clipWidthPx) : []),
    [clip.waveform, clipWidthPx],
  );
  const accessibleLabel = `${clip.label}, ${trackLabel}, ${formatTimecode(clip.start, fps, true)} – ${formatTimecode(clip.end, fps, true)}`;
  const showVisualLabel = kind !== "voiceover";

  return (
    <TimelineParts.Clip
      value={clip.id}
      style={{ insetInlineStart: frameToPixel(clip.start, pixelsPerFrame), width: clipWidthPx }}
      index={index}
      aria-description={instructions}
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
        clip.locked ? "cursor-default" : "cursor-grab",
        "data-moving:cursor-grabbing data-moving:opacity-60",
        isSelected || clip.marked
          ? "z-10 border-primary ring-1 ring-primary"
          : clip.warning
            ? "border-warning ring-1 ring-warning"
            : clip.highlighted
              ? "border-change ring-1 ring-change-ring"
              : "border-border hover:border-border-strong",
      )}
    >
      {(isSelected || clip.marked) && clip.highlighted ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-10 h-1 bg-change"
        />
      ) : null}
      {!clip.locked ? (
        <span
          data-span-edge="start"
          className="absolute inset-y-0 left-0 z-10 flex w-2 max-w-1/4 cursor-ew-resize items-center justify-center"
          aria-hidden="true"
        >
          <span className="h-3/5 w-0.5 rounded-full bg-transparent transition-colors duration-100 group-hover/clip:bg-ink/60 group-focus-visible/clip:bg-ink/60 motion-reduce:transition-none" />
        </span>
      ) : null}

      {clip.thumbnails && clip.thumbnails.length > 0 ? (
        <div className="pointer-events-none flex min-h-0 flex-1 overflow-hidden" aria-hidden="true">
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
          {clip.label}
        </span>
      ) : null}

      {!clip.locked ? (
        <span
          data-span-edge="end"
          className="absolute inset-y-0 right-0 z-10 flex w-2 max-w-1/4 cursor-ew-resize items-center justify-center"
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
function useFramesInView() {
  const [width, setWidth] = useState(0);
  const viewport = useRef<HTMLDivElement>(null);
  const [slices, setSlices] = useState({ first: 0, last: 2 });
  const scrollerRef = useCallback((scroller: HTMLDivElement | null) => {
    if (!scroller) {
      return;
    }
    viewport.current = scroller;
    const update = () => {
      const { clientWidth, scrollLeft } = scroller;
      const first = Math.floor(scrollLeft / SLICE_WIDTH) - 1;
      const last = Math.ceil((scrollLeft + clientWidth) / SLICE_WIDTH) + 1;
      setSlices((shown) =>
        shown.first === first && shown.last === last ? shown : { first, last },
      );
    };
    const resize = () => {
      setWidth(scroller.clientWidth);
      update();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(scroller);
    resize();
    scroller.addEventListener("scroll", update, { passive: true });
    return () => {
      viewport.current = null;
      observer.disconnect();
      scroller.removeEventListener("scroll", update);
    };
  }, []);
  return {
    width,
    viewport,
    slices,
    scrollerRef,
  };
}

interface TimelineTracksLayerProps {
  readonly sequence: TimelineSequence | undefined;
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
  sequence,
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
  const order = useMemo(
    () =>
      stableClips
        .filter((clip) => clip.track === sequence?.track)
        .sort((a, b) => a.start - b.start)
        .map((clip) => clip.id),
    [stableClips, sequence?.track],
  );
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
      order={order}
      {...(sequence ? { sequence } : null)}
      onValueChange={handleValueChange}
      totalFrames={totalFrames}
      minClipFrames={minClipFrames}
      trackOrder={trackOrder}
      allowOverlap={allowOverlap}
      fps={fps}
    >
      {(state) => {
        const liveClips = state.draft ? state.draft.spans : state.value;
        const moving = state.moving;
        const positions = new Map((moving?.order ?? order).map((id, index) => [id, index]));
        const movingId = moving?.keys[0];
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
              const continuous = track.id === sequence?.track;
              let lane = liveClips.filter((clip) => clip.track === track.id);
              if (continuous && moving) {
                let frame = 0;
                lane = lane
                  .sort((a, b) => (positions.get(a.id) ?? 0) - (positions.get(b.id) ?? 0))
                  .map((clip) => {
                    const start = frame;
                    frame += clip.end - clip.start;
                    return clip.start === start ? clip : { ...clip, start, end: frame };
                  });
              }
              const insertion =
                continuous && movingId ? lane.find((clip) => clip.id === movingId) : undefined;
              const trackClips = clipsToDraw(lane, firstFrame, lastFrame, [
                selectedClipId,
                state.draft?.id,
                movingId,
              ]);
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
                        index={positions.get(clip.id) ?? -1}
                        instructions={continuous ? sequence.messages.instructions : undefined}
                        trackLabel={track.label}
                        trackKind={track.kind}
                        fps={fps}
                        pixelsPerFrame={pixelsPerFrame}
                        isSelected={selectedClipId === clip.id}
                        {...(onSelectClip !== undefined ? { onSelectClip } : null)}
                      />
                    ))}
                    {trackClips.map((clip) =>
                      clip.effect || clip.transition ? (
                        <TimelineClipMarkers
                          key={`markers-${clip.id}`}
                          clip={clip}
                          left={frameToPixel(clip.start, pixelsPerFrame)}
                          width={frameToPixel(clip.end - clip.start, pixelsPerFrame)}
                        />
                      ) : null,
                    )}
                    {insertion ? (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-y-0 z-30 w-1 bg-change"
                        style={{ left: frameToPixel(insertion.start, pixelsPerFrame) }}
                      />
                    ) : null}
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
  sequence,
  fitLabel = "Fit",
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
  defaultPixelsPerFrame,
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
  const { width, viewport, slices, scrollerRef } = useFramesInView();
  /** Shows the whole film, however short its shots get. Zooming out further would show nothing more. */
  const fit = (width || 1) / Math.max(1, totalFrames);
  const ppf = Math.max(fit, controlledPpf ?? uncontrolledPpf ?? fit);
  const rulerRef = useRef<HTMLDivElement | null>(null);
  const scrubbingRef = useRef(false);

  // Exact film width in pixels so clips, ruler ticks, playhead and scrubbing share one scale.
  const stageWidth = Math.max(1, frameToPixel(totalFrames, ppf));
  const firstFrame = (slices.first * SLICE_WIDTH) / ppf;
  const lastFrame = (slices.last * SLICE_WIDTH) / ppf;
  const rulerFrames = Math.max(totalFrames, Math.ceil(width / ppf));
  const ticks = useMemo(
    () =>
      computeRulerTicks(rulerFrames, fps, ppf).filter(
        ({ frame }) => frame >= firstFrame && frame <= lastFrame,
      ),
    [rulerFrames, fps, ppf, firstFrame, lastFrame],
  );

  const setZoom = (next: number) => {
    const clamped = clampZoom(next, fit, Math.max(12, fit * 4));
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

  const handleRulerPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    scrubbingRef.current = true;
    updatePlayheadFromClientX(event.clientX);
  };

  const handleRulerPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!scrubbingRef.current) {
      return;
    }
    updatePlayheadFromClientX(event.clientX);
  };

  const handleRulerPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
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
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle bg-panel px-3 py-2">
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
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle bg-panel px-3 py-2">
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
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setUncontrolledPpf(undefined);
              onPixelsPerFrameChange?.(fit);
              viewport.current?.scrollTo({ left: 0 });
            }}
          >
            {fitLabel}
          </Button>
          <IconButton
            disabled={ppf <= fit}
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
              {track.onActivate ? (
                <Button
                  className="min-w-0 truncate px-0 text-xs"
                  variant="ghost"
                  size="sm"
                  onClick={track.onActivate}
                >
                  {track.label}
                </Button>
              ) : (
                track.label
              )}
            </div>
          ))}
        </div>

        <div
          ref={scrollerRef}
          className="relative min-w-0 flex-1 overflow-x-auto overflow-y-hidden bg-lane"
        >
          <div
            className="relative min-w-full overflow-clip bg-lane"
            style={{ width: `${stageWidth}px` }}
          >
            <div className="relative h-ruler min-w-full overflow-hidden border-b border-border-subtle bg-sidebar">
              <div
                ref={rulerRef}
                role="slider"
                tabIndex={0}
                aria-label={playheadLabel}
                aria-valuemin={0}
                aria-valuemax={totalFrames}
                aria-valuenow={playheadFrame}
                aria-valuetext={formatTimecode(playheadFrame, fps, true)}
                className="relative h-ruler min-w-full cursor-ew-resize touch-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus"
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

            {width > 0 ? (
              <TimelineTracksLayer
                sequence={sequence}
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
            ) : null}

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
