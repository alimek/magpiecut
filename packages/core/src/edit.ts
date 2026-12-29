import { Result, Schema } from "effect";
import { findCutProblems } from "./cut-rules.ts";
import type { CutProblem } from "./cut-rules.ts";
import { Cut, ClipId, VideoClip } from "./cut.ts";
import {
  playbackRate,
  Colour,
  Movement,
  SpeedPercent,
  Transition,
  ShotSound,
  FadeFrames,
} from "./effects.ts";
import { layMusic, musicOf } from "./music.ts";
import type { AssetId, FrameRate, MediaAsset } from "./media.ts";

type Placement = Pick<VideoClip, "startFrame" | "durationFrames">;

const { assetId, label, sourceInMs, durationFrames, livePart } = VideoClip.fields;
const { framing, subject, readableText } = VideoClip.fields;
const source = { assetId, label, sourceInMs, livePart, framing, subject, readableText };
const index = Schema.Int;
const effectEdits = [
  Schema.TaggedStruct("SetMusicLevel", {
    gainDb: Schema.Finite.check(Schema.isBetween({ minimum: -60, maximum: 0 })),
  }),
  Schema.TaggedStruct("SetSpeed", { id: ClipId, speedPercent: SpeedPercent }),
  Schema.TaggedStruct("SetColour", { id: ClipId, colour: Schema.NullOr(Colour) }),
  Schema.TaggedStruct("SetMovement", { id: ClipId, movement: Schema.NullOr(Movement) }),
  Schema.TaggedStruct("SetSound", { id: ClipId, sound: Schema.NullOr(ShotSound) }),
  Schema.TaggedStruct("SetTransition", { id: ClipId, transitionIn: Schema.NullOr(Transition) }),
  Schema.TaggedStruct("SetFilmFades", { fadeInFrames: FadeFrames, fadeOutFrames: FadeFrames }),
] as const;
const effectTags = new Set<string>(effectEdits.map((edit) => edit.fields._tag.schema.literal));

export const CutEdit = Schema.Union([
  Schema.TaggedStruct("Insert", {
    index,
    clip: Schema.Struct({ ...source, durationFrames, id: ClipId }),
  }),
  ...effectEdits,
  Schema.TaggedStruct("Move", { id: ClipId, index }),
  Schema.TaggedStruct("Remove", { id: ClipId }),
  Schema.TaggedStruct("Trim", { id: ClipId, sourceInMs, durationFrames }),
  Schema.TaggedStruct("Replace", { id: ClipId, source: Schema.Struct(source) }),
  Schema.TaggedStruct("ResizeScene", { id: ClipId, durationFrames }),
]);
export type CutEdit = typeof CutEdit.Type;

export type EditContext = Pick<Cut, "createdAt" | "instruction" | "id"> & {
  readonly assets: ReadonlyMap<AssetId, MediaAsset>;
  readonly frameRate: FrameRate;
};

type EffectTag = (typeof effectEdits)[number]["Type"]["_tag"];
const isEffect = (tag: CutEdit["_tag"]): tag is EffectTag => effectTags.has(tag);

export type EditError =
  | { readonly _tag: "InvalidEdit" }
  | { readonly _tag: "InvalidEffect"; readonly effect: EffectTag }
  | {
      readonly _tag: "InvalidVideo" | "MissingHandle";
      readonly problems: ReadonlyArray<CutProblem>;
      /** Proposed order, so an error can identify a shot even after a move or insertion. */
      readonly proposed: Pick<Cut, "video" | "fadeInFrames" | "fadeOutFrames">;
    };

const end = (item: Placement) => item.startFrame + item.durationFrames;
const byStart = (a: Placement, b: Placement) => a.startFrame - b.startFrame;
const validIndex = (index: number, length: number) =>
  Number.isInteger(index) && index >= 0 && index < length;

// A scene owns whole shots. Shortening can discard several shots. Extending uses
// the last shot's handles (or holds a photo), subject to the source check below.
function resizeScene(video: Array<VideoClip>, scene: Placement, length: number): boolean {
  const first = video.findIndex((clip) => clip.startFrame === scene.startFrame);
  const last = video.findIndex((clip) => end(clip) === end(scene));
  if (first < 0 || last < first || length <= 0) {
    return false;
  }
  const limit = scene.startFrame + length;
  const tail = video.findIndex(
    (clip, index) => index >= first && (index === last || end(clip) >= limit),
  );
  const clip = video[tail];
  if (!clip) {
    return false;
  }
  video.splice(tail, last - tail + 1, { ...clip, durationFrames: limit - clip.startFrame });
  return true;
}

// Mutate only the working copy. Return the original timeline boundary where
// the change in length takes effect, or undefined for an invalid edit.
function apply(video: Array<VideoClip>, cut: Cut, edit: CutEdit): number | undefined {
  if (edit._tag === "SetMusicLevel") {
    return cut.music.length ? 0 : undefined;
  }
  if (edit._tag === "SetFilmFades") {
    return 0;
  }
  if (edit._tag === "Insert") {
    if (
      !validIndex(edit.index, video.length + 1) ||
      video.some((clip) => clip.id === edit.clip.id)
    ) {
      return undefined;
    }
    const last = video.at(-1);
    const at = video[edit.index]?.startFrame ?? (last ? end(last) : 0);
    video.splice(edit.index, 0, { ...edit.clip, startFrame: at });
    return at;
  }
  if (edit._tag === "ResizeScene") {
    const scene = cut.scenes.find((item) => item.id === edit.id);
    return scene !== undefined && resizeScene(video, scene, edit.durationFrames)
      ? end(scene)
      : undefined;
  }
  const index = video.findIndex((item) => item.id === edit.id);
  const clip = video[index];
  if (!clip) {
    return undefined;
  }
  switch (edit._tag) {
    case "SetSpeed": {
      const { speedPercent = 100, ...rest } = clip;
      video[index] = {
        ...rest,
        durationFrames: Math.max(
          1,
          Math.round((clip.durationFrames * speedPercent) / edit.speedPercent),
        ),
        ...(edit.speedPercent !== 100 && { speedPercent: edit.speedPercent }),
      };
      break;
    }
    case "SetColour": {
      const { colour: _old, ...rest } = clip;
      video[index] = edit.colour === null ? rest : { ...rest, colour: edit.colour };
      break;
    }
    case "SetMovement": {
      const { movement: _old, ...rest } = clip;
      video[index] = edit.movement === null ? rest : { ...rest, movement: edit.movement };
      break;
    }
    case "SetSound": {
      const { sound: _old, ...rest } = clip;
      video[index] = edit.sound === null ? rest : { ...rest, sound: edit.sound };
      break;
    }
    case "SetTransition": {
      const { transitionIn: _old, ...rest } = clip;
      video[index] =
        edit.transitionIn === null ? rest : { ...rest, transitionIn: edit.transitionIn };
      break;
    }
    case "Move":
      if (!validIndex(edit.index, video.length)) {
        return undefined;
      }
      video.splice(index, 1);
      video.splice(edit.index, 0, clip);
      break;
    case "Remove":
      video.splice(index, 1);
      break;
    case "Trim":
      video[index] = { ...clip, sourceInMs: edit.sourceInMs, durationFrames: edit.durationFrames };
      break;
    case "Replace": {
      const {
        id,
        startFrame,
        durationFrames: length,
        speedPercent,
        colour,
        movement,
        sound,
      } = clip;
      const same = clip.assetId === edit.source.assetId && clip.livePart === edit.source.livePart;
      video[index] = {
        id,
        startFrame,
        durationFrames: length,
        ...(clip.transitionIn && { transitionIn: clip.transitionIn }),
        ...(same && speedPercent && { speedPercent }),
        ...(same && colour && { colour }),
        ...(same && movement && { movement }),
        ...(same && sound && { sound }),
        ...edit.source,
      };
      break;
    }
  }
  return end(clip);
}

const invalid = Result.fail({ _tag: "InvalidEdit" } as const);

export function editCut(
  cut: Cut,
  edit: CutEdit,
  context: EditContext,
): Result.Result<Cut, EditError> {
  const tag = edit._tag;
  if (!Schema.is(CutEdit)(edit)) {
    return isEffect(tag) ? Result.fail({ _tag: "InvalidEffect", effect: tag }) : invalid;
  }
  const original = cut.video.toSorted(byStart);
  const shots = [...original];
  if (context.id === cut.id || new Set(original.map((item) => item.id)).size !== original.length) {
    return invalid;
  }
  // Trimming the left edge changes how long a still is held, never its source position.
  const trimmed = edit._tag === "Trim" ? original.find((clip) => clip.id === edit.id) : undefined;
  const still =
    trimmed &&
    (trimmed.livePart === "photo" || context.assets.get(trimmed.assetId)?.kind === "photo");
  const at = apply(shots, cut, edit._tag === "Trim" && still ? { ...edit, sourceInMs: 0 } : edit);
  if (at === undefined) {
    return invalid;
  }
  let length = 0;
  // A transition belongs to the pair. Breaking that pair removes it.
  const predecessors = new Map(original.map((clip, i) => [clip.id, original[i - 1]?.id]));
  const video = shots.map((clip, i) => {
    const startFrame = length;
    length += clip.durationFrames;
    if (clip.transitionIn && predecessors.get(clip.id) !== shots[i - 1]?.id) {
      const { transitionIn: _removed, ...rest } = clip;
      return { ...rest, startFrame };
    }
    return { ...clip, startFrame };
  });
  const fades =
    edit._tag === "SetFilmFades"
      ? { fadeInFrames: edit.fadeInFrames, fadeOutFrames: edit.fadeOutFrames }
      : {};
  const proposed = {
    video,
    fadeInFrames: cut.fadeInFrames ?? 0,
    fadeOutFrames: cut.fadeOutFrames ?? 0,
    ...fades,
  };
  const problems = findCutProblems(proposed, context.assets, context.frameRate);
  if (problems.length) {
    return Result.fail({
      _tag: problems.some((p) => p._tag === "MissingHandle") ? "MissingHandle" : "InvalidVideo",
      problems,
      proposed,
    });
  }
  if (
    video.some((clip) => {
      const kind = context.assets.get(clip.assetId)?.kind;
      return (
        (kind === "livePhoto") !== (clip.livePart !== undefined) ||
        ((kind === "photo" || clip.livePart === "photo") && clip.sourceInMs !== 0)
      );
    })
  ) {
    return invalid;
  }

  const version = {
    id: context.id,
    createdAt: context.createdAt,
    instruction: context.instruction,
    parentVersion: cut.version,
    manual: true,
    version: cut.version + 1,
  };
  if (edit._tag === "SetMusicLevel") {
    return Result.succeed({
      ...cut,
      ...version,
      music: cut.music.map((clip) => ({ ...clip, gainDb: edit.gainDb })),
    });
  }
  if (isEffect(tag) && tag !== "SetSpeed") {
    return Result.succeed({ ...cut, ...version, ...fades, video });
  }
  const positions = new Map(video.map((clip) => [clip.id, clip]));
  function fit<T extends Placement>(item: T, startFrame: number) {
    const durationFrames = Math.min(item.durationFrames, length - startFrame);
    return durationFrames > 0 ? [{ ...item, startFrame, durationFrames }] : [];
  }
  function follow<T extends Placement>(item: T) {
    const host = original.find(
      (clip) => clip.startFrame <= item.startFrame && item.startFrame < end(clip),
    );
    if (!host) {
      return [];
    }
    const moved = positions.get(host.id);
    const elapsed = item.startFrame - host.startFrame;
    const offset =
      moved && edit._tag === "SetSpeed" && host.id === edit.id
        ? Math.min(
            moved.durationFrames - 1,
            Math.round((elapsed * playbackRate(host)) / playbackRate(moved)),
          )
        : elapsed;
    return moved && offset < moved.durationFrames ? fit(item, moved.startFrame + offset) : [];
  }

  // Match titles before delaying any lines. A delay can land exactly on
  // another line's original start. For ties, pair titles with the first line.
  const narrationStarts = new Map<number, number>();
  function narrate<T extends Placement>(lines: ReadonlyArray<T>) {
    let available = 0;
    return lines
      .flatMap(follow)
      .toSorted(byStart)
      .flatMap((line) => {
        const start = Math.max(available, line.startFrame);
        if (!narrationStarts.has(line.startFrame)) {
          narrationStarts.set(line.startFrame, start);
        }
        available = start + line.durationFrames;
        return fit(line, start);
      });
  }
  const voice = narrate(cut.voice);
  const voiceScript = cut.voiceScript && narrate(cut.voiceScript);
  const titles = cut.titles
    .flatMap(follow)
    .flatMap((title) => fit(title, narrationStarts.get(title.startFrame) ?? title.startFrame))
    .toSorted(byStart);

  const last = original.at(-1);
  const oldLength = last ? end(last) : 0;
  const delta = length - oldLength;
  // Insertions at a boundary belong to the following scene, except at film end.
  const ripple = (frame: number) => {
    if (edit._tag === "Move") {
      // Keep scene boundaries between the same shot slots, even if the new
      // occupant is longer. Preserve a partial slot up to its new end.
      const slot = original.findIndex((clip) => frame < end(clip));
      const before = original[slot];
      const after = video[slot];
      return before && after
        ? after.startFrame + Math.min(frame - before.startFrame, after.durationFrames)
        : frame;
    }
    if (edit._tag === "Insert") {
      return frame > at || frame === oldLength ? frame + delta : frame;
    }
    return frame >= at ? frame + delta : Math.min(frame, at + delta);
  };
  const song = delta ? musicOf(cut) : undefined;
  const next: Cut = {
    ...cut,
    ...version,
    video,
    titles,
    voice,
    ...(voiceScript && { voiceScript }),
    graphics: cut.graphics.flatMap(follow).toSorted(byStart),
    music: song
      ? layMusic(song, length, context.frameRate)
      : cut.music.flatMap((item) => fit(item, item.startFrame)),
    scenes: cut.scenes.flatMap((scene) => {
      const startFrame = ripple(scene.startFrame);
      const stop = ripple(end(scene));
      return fit({ ...scene, durationFrames: stop - startFrame }, startFrame);
    }),
  };
  return Schema.is(Cut)(next) ? Result.succeed(next) : invalid;
}
