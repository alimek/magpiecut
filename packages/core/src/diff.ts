import { Equal } from "effect";
import type { Cut } from "./cut.ts";

const tracks = ["video", "titles", "graphics", "voice", "music", "scenes"] as const;
type Track = (typeof tracks)[number];
type Item = Cut[Track][number];

export type CutChange = { readonly track: Track } & (
  | { readonly _tag: "Added"; readonly after: Item }
  | { readonly _tag: "Removed"; readonly before: Item }
  | { readonly _tag: "Changed" | "Shifted"; readonly before: Item; readonly after: Item }
);

/** IDs persist across versions. A shift alone doesn't imply new content. */
export function diffCuts(before: Cut, after: Cut) {
  const changes: Array<CutChange> = [];
  for (const track of tracks) {
    const previous = new Map(before[track].map((item) => [item.id, item] as const));
    for (const item of after[track]) {
      const old = previous.get(item.id);
      if (!old) {
        changes.push({ _tag: "Added", track, after: item });
        continue;
      }
      previous.delete(item.id);
      if (!Equal.equals({ ...old, startFrame: item.startFrame }, item)) {
        changes.push({ _tag: "Changed", track, before: old, after: item });
      } else if (old.startFrame !== item.startFrame) {
        changes.push({ _tag: "Shifted", track, before: old, after: item });
      }
    }
    for (const item of previous.values()) {
      changes.push({ _tag: "Removed", track, before: item });
    }
  }
  return { changes, durationDeltaFrames: duration(after) - duration(before) };
}

function duration(cut: Cut) {
  return cut.video.reduce((sum, clip) => sum + clip.durationFrames, 0);
}
