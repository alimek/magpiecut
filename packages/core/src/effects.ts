import type { VideoClip } from "./cut.ts";
import type { pictureLayout } from "./framing.ts";

export const playbackRate = (clip: Pick<VideoClip, "speedPercent">) =>
  (clip.speedPercent ?? 100) / 100;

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
