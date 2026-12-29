import { Schema } from "effect";
import type { VideoClip } from "./cut.ts";
import type { pictureLayout } from "./framing.ts";

export const FadeFrames = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0));
export const SpeedPercent = Schema.Int.check(Schema.isBetween({ minimum: 25, maximum: 400 }));
export const Transition = Schema.Struct({
  kind: Schema.Literals(["dissolve", "dipBlack", "dipWhite"]),
  durationFrames: Schema.Int.check(Schema.isGreaterThanOrEqualTo(2)),
});
const correction = Schema.Finite.check(Schema.isBetween({ minimum: -100, maximum: 100 }));
export const Colour = Schema.Union([
  Schema.Literals(["sunset", "cool", "mono"]),
  Schema.Struct({
    brightness: correction,
    contrast: correction,
    saturation: correction,
    warmth: correction,
  }),
]);
export const Movement = Schema.Literals(["push", "pull", "panLeft", "panRight", "static"]);
export const ShotSound = Schema.Struct({
  gainDb: Schema.Finite.check(Schema.isBetween({ minimum: -60, maximum: 12 })),
  muted: Schema.Boolean,
  fadeInFrames: FadeFrames,
  fadeOutFrames: FadeFrames,
});

export const playbackRate = (clip: Pick<VideoClip, "speedPercent">) =>
  (clip.speedPercent ?? 100) / 100;

/** The sound a shot plays with. Live Photos and shots at a changed speed are silent
 * until somebody chooses a level: their snippets of speech and music come out distorted. */
export const soundOf = (
  clip: Pick<VideoClip, "livePart" | "sound" | "speedPercent">,
): typeof ShotSound.Type =>
  clip.sound ?? {
    gainDb: 0,
    muted: clip.livePart === "video" || playbackRate(clip) !== 1,
    fadeInFrames: 0,
    fadeOutFrames: 0,
  };

/** Spare film frames before and after the edit. The incoming shot owns the odd frame. */
export function handles(clip: VideoClip, next?: VideoClip) {
  return {
    before: Math.floor((clip.transitionIn?.durationFrames ?? 0) / 2),
    after: Math.ceil((next?.transitionIn?.durationFrames ?? 0) / 2),
  };
}

export function colourValues(colour: NonNullable<VideoClip["colour"]>) {
  switch (colour) {
    case "sunset":
      return { brightness: 4, contrast: 8, saturation: 12, warmth: 45 };
    case "cool":
      return { brightness: 0, contrast: 10, saturation: -12, warmth: -40 };
    case "mono":
      return { brightness: 0, contrast: 14, saturation: -100, warmth: 0 };
    default:
      return colour;
  }
}

const moveAmount = 0.12;

/** Linear camera move. Translation is a fraction of the canvas, relative to the centre.
 * The pivot stays in frame even when the subject is at the edge. */
export function cameraAt(
  layout: ReturnType<typeof pictureLayout>,
  movement: VideoClip["movement"],
  still: boolean,
  progress: number,
) {
  const t = Math.min(1, Math.max(0, progress));
  const pan = movement === "panLeft" || movement === "panRight";
  const zoom = pan
    ? moveAmount
    : movement === "push"
      ? moveAmount * t
      : movement === "pull"
        ? moveAmount * (1 - t)
        : !movement && still
          ? (layout.zoom - 1) * t
          : 0;
  // Keep the pivot near the subject. Pan left moves the camera to the left.
  const left = Math.max(0, layout.focusX - 0.25, layout.focusX - (1 - layout.focusX) / moveAmount);
  const right = Math.min(1, layout.focusX + 0.25, layout.focusX + layout.focusX / moveAmount);
  const x = pan ? left + (right - left) * (movement === "panLeft" ? 1 - t : t) : layout.focusX;
  return { scale: 1 + zoom, x: (0.5 - x) * zoom, y: (0.5 - layout.focusY) * zoom };
}
