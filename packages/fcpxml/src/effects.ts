import { cameraAt } from "@magpiecut/core";
import type { pictureLayout, VideoClip } from "@magpiecut/core";
import { tag } from "./xml.ts";

type Clock = (frame: number) => string;

// Built-in effects used by Resolve's FCPXML writer.
export const dissolve = tag("effect", {
  id: "dissolve",
  name: "Cross Dissolve",
  uid: "FxPlug:4731E73A-8DAC-4113-9A30-AE85B1761265",
});
export const dip = tag("effect", {
  id: "dip",
  name: "Fade To Color",
  uid: "FxPlug:F779C565-486D-4633-8035-0374B4DB8F5C",
});

export function transition(
  incoming: NonNullable<VideoClip["transitionIn"]>,
  at: number,
  time: Clock,
) {
  const { kind, durationFrames } = incoming;
  const cross = kind === "dissolve";
  const effect = cross
    ? tag("param", { name: "ease", key: 50, value: -1 })
    : tag("param", { name: "color", key: 3, value: kind === "dipWhite" ? "1 1 1 1" : "0 0 0 1" });
  return tag(
    "transition",
    {
      name: cross ? "Cross Dissolve" : "Dip To Color Dissolve",
      offset: time(at - Math.floor(durationFrames / 2)),
      duration: time(durationFrames),
    },
    tag("filter-video", { ref: cross ? "dissolve" : "dip", name: "Transition" }, effect),
  );
}

export function fades(name: string, enter: number, leave: number, time: Clock) {
  if (!enter && !leave) {
    return "";
  }
  const fade = (edge: string, frames: number) =>
    frames ? tag(edge, { type: "linear", duration: time(frames) }) : "";
  return tag("param", { name }, fade("fadeIn", enter) + fade("fadeOut", leave));
}

export function transform(
  clip: VideoClip,
  layout: ReturnType<typeof pictureLayout>,
  aspect: number,
  davinci: boolean,
  still: boolean,
  local: Clock,
) {
  // FCPXML measures both axes in percent of film height with y upwards.
  // Resolve scales the translation along with the fill.
  const fill = davinci ? Math.max(layout.width, layout.height) : 1;
  function pose(progress: number) {
    const { scale, x, y } = cameraAt(layout, clip.movement, still, progress);
    const horizontal = (layout.left + (layout.width - 1) / 2) * scale + x;
    const vertical = (layout.top + (layout.height - 1) / 2) * scale + y;
    return {
      position: `${(horizontal * 100 * aspect) / fill} ${(-vertical * 100) / fill}`,
      scale: `${scale} ${scale}`,
    };
  }
  const start = pose(0);
  const last = clip.startFrame + clip.durationFrames - 1;
  const end = pose(last === clip.startFrame ? 0 : 1);
  const key = (frame: number, value: string) =>
    tag("keyframe", { time: local(frame), value, curve: "linear", interp: "linear" });
  function animate(field: "position" | "scale") {
    if (start[field] === end[field]) {
      return "";
    }
    return tag(
      "param",
      { name: field },
      tag("keyframeAnimation", {}, key(clip.startFrame, start[field]) + key(last, end[field])),
    );
  }
  const animation = animate("position") + animate("scale");
  return animation || start.position !== "0 0" || start.scale !== "1 1"
    ? tag("adjust-transform", start, animation)
    : "";
}
