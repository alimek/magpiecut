import {
  AssetId,
  SpeedPercent,
  Colour,
  Movement,
  Transition,
  FadeFrames,
  ShotSound,
  sourceSpanMs,
  Framing,
  ClipId,
  findCutProblems,
  framesToMs,
  layMusic,
  layVoice,
  msToFrames,
  musicOf,
  recordedFrames,
} from "@magpiecut/core";
import type {
  AssetDescription,
  Brief,
  Cut,
  CutId,
  CutProblem,
  FrameRate,
  MediaAsset,
  Scene,
  VideoClip,
  VoiceLine,
} from "@magpiecut/core";
import { Schema, Effect, Option } from "effect";

/**
 * The form in which AI writes a film. It lists shots in order with lengths in milliseconds, and we
 * place them on the timeline, so it can't leave gaps or get frame numbers wrong.
 */
const text = Schema.String.check(Schema.isMaxLength(4000));
const offset = Schema.Finite.check(Schema.isBetween({ minimum: 0, maximum: 86_400_000 }));
const draftFields = {
  fadeInFrames: FadeFrames,
  fadeOutFrames: FadeFrames,
  music: Schema.NullOr(
    Schema.Struct({
      description: text,
      tempoBpm: Schema.NullOr(Schema.Finite.check(Schema.isLessThanOrEqualTo(1000))),
    }),
  ),
  scenes: Schema.Array(
    Schema.Struct({
      id: text,
      name: text,
      note: text,
      picture: Schema.NullOr(
        Schema.Struct({
          description: text,
          startMs: offset,
          durationMs: Schema.Finite,
          transparent: Schema.Boolean,
        }),
      ).pipe(Schema.catchDecoding(() => Effect.succeed(Option.some(null)))),
      shots: Schema.Array(
        Schema.Struct({
          durationMs: Schema.Finite,
          item: text,
          framing: Schema.NullOr(Framing),
          transitionIn: Schema.NullOr(Transition),
          speedPercent: Schema.NullOr(SpeedPercent),
          colour: Schema.NullOr(Colour),
          movement: Schema.NullOr(Movement),
          sound: Schema.NullOr(ShotSound),
          label: text,
          startMs: offset,
        }),
      ),
      titles: Schema.Array(
        Schema.Struct({
          durationMs: Schema.Finite,
          startMs: offset,
          style: Schema.Literals(["opening", "subtitle", "closing"]),
          text,
        }),
      ),
      voice: Schema.Array(Schema.Struct({ startMs: offset, text })),
    }),
  ),
};
export const Draft = Schema.Struct(draftFields);
export type Draft = typeof Draft.Type;

export const RevisedDraft = Schema.Struct({
  ...draftFields,
  changes: Schema.Array(text).check(Schema.isMaxLength(6)),
});

/** AI sees short references instead of our identifiers. */
export type Footage = ReadonlyMap<string, MediaAsset>;

export type DraftContext = {
  readonly createdAt: string;
  readonly footage: Footage;
  readonly descriptions: ReadonlyMap<AssetId, AssetDescription>;
  readonly frameRate: FrameRate;
  readonly id: CutId;
  readonly instruction: string;
  /** The version this one is made from. Voice, music and pictures it already has are kept. */
  readonly previous?: Cut | undefined;
  readonly version: number;
  readonly voiceLanguage: string;
};

/** An unhurried reading speed. */
const SPOKEN_CHARACTERS_PER_SECOND = 15;

const endOf = ({ durationFrames, startFrame }: Pick<VideoClip, "durationFrames" | "startFrame">) =>
  startFrame + durationFrames;

// Check before building any track. In particular, music repeats to the end of the film.
export function draftLimit(draft: Draft, rate: FrameRate): string | undefined {
  if (draft.scenes.length > 300) {
    return "Use at most 300 scenes.";
  }
  let clips = 0;
  let frames = 0;
  for (const scene of draft.scenes) {
    clips += scene.shots.length + scene.voice.length + scene.titles.length;
    if (clips > 3000) {
      return "Use at most 3000 shots, titles and voice lines in total.";
    }
    for (const shot of scene.shots) {
      if (shot.durationMs < 1 || shot.durationMs > 600_000) {
        return "Each shot must last between 1 ms and 10 minutes.";
      }
      frames += Math.max(1, msToFrames(shot.durationMs, rate));
    }
    if (frames > msToFrames(3_600_000, rate)) {
      return "The film must be at most one hour long.";
    }
  }
  return undefined;
}

export const nextVersion = (cuts: ReadonlyArray<Cut>): number =>
  Math.max(0, ...cuts.map(({ version }) => version)) + 1;

const sceneRef = (index: number) => `s${index + 1}`;

/**
 * Lets clips keep their ID from the previous version, so a comparison shows what really changed.
 * Each old clip is used once, and the first rule that finds one decides.
 */
const keepIds = <New extends object, Old extends { readonly id: ClipId }>(
  clips: ReadonlyArray<New>,
  old: ReadonlyArray<Old>,
  rules: ReadonlyArray<(clip: New, old: Old) => boolean>,
  newId: (index: number) => ClipId,
): ReadonlyArray<New & { readonly id: ClipId }> => {
  const free = new Set(old);
  const kept = new Map<New, ClipId>();
  for (const rule of rules) {
    for (const clip of clips) {
      const match = kept.has(clip) ? undefined : [...free].find((other) => rule(clip, other));
      if (match) {
        free.delete(match);
        kept.set(clip, match.id);
      }
    }
  }
  return clips.map((clip, index) => ({ ...clip, id: kept.get(clip) ?? newId(index) }));
};

export const cutFromDraft = (draft: Draft, context: DraftContext): Cut => {
  const { footage, frameRate, previous, version } = context;
  const frames = (ms: number) => Math.max(0, msToFrames(ms, frameRate));
  const clipId = (kind: string, index: number) => ClipId.make(`v${version}-${kind}-${index + 1}`);

  const shots: Array<Omit<VideoClip, "id">> = [];
  const scenes: Array<Scene> = [];
  const oldScenes = new Map(previous?.scenes.map((scene, index) => [sceneRef(index), scene]));
  let position = 0;
  for (const scene of draft.scenes) {
    const startFrame = position;
    for (const shot of scene.shots) {
      const moving = shot.item.endsWith("-video");
      const candidate = footage.get(moving ? shot.item.slice(0, -6) : shot.item);
      const asset = moving && candidate?.kind !== "livePhoto" ? undefined : candidate;
      const live = asset?.kind === "livePhoto";
      const durationFrames = Math.max(1, frames(shot.durationMs));
      const description = asset && context.descriptions.get(asset.id);
      shots.push({
        ...(shot.speedPercent !== 100 && shot.speedPercent && { speedPercent: shot.speedPercent }),
        ...(shot.colour && { colour: shot.colour }),
        ...(shot.movement && { movement: shot.movement }),
        ...(shot.transitionIn && { transitionIn: shot.transitionIn }),
        ...(shot.sound && { sound: shot.sound }),
        ...(shot.framing && { framing: shot.framing }),
        ...(description?.subject && { subject: description.subject }),
        ...(description?.readableText !== undefined && { readableText: description.readableText }),
        // An invented reference stays as it is, for `findCutProblems` to report.
        ...(live ? { livePart: moving ? ("video" as const) : ("photo" as const) } : null),
        assetId: asset?.id ?? AssetId.make(shot.item),
        durationFrames,
        label: shot.label,
        sourceInMs:
          asset && (live ? !moving : asset.durationMs === undefined)
            ? 0
            : Math.max(0, Math.round(shot.startMs)),
        startFrame: position,
      });
      position += durationFrames;
    }
    scenes.push({
      durationFrames: Math.max(1, position - startFrame),
      id: oldScenes.get(scene.id)?.id ?? clipId("scene", scenes.length),
      name: scene.name,
      note: scene.note,
      startFrame,
    });
    oldScenes.delete(scene.id);
  }
  const video = keepIds(
    shots,
    previous?.video ?? [],
    [
      (shot, old) =>
        shot.assetId === old.assetId &&
        shot.livePart === old.livePart &&
        shot.sourceInMs === old.sourceInMs,
      (shot, old) =>
        shot.assetId === old.assetId &&
        shot.livePart === old.livePart &&
        shot.sourceInMs < old.sourceInMs + sourceSpanMs(old, frameRate) &&
        old.sourceInMs < shot.sourceInMs + sourceSpanMs(shot, frameRate),
    ],
    (index) => clipId("shot", index),
  );
  const filmEnd = position;
  const starts = scenes.map(({ startFrame }) => startFrame);

  const newTitles = draft.scenes.flatMap((scene, index) =>
    scene.titles.map((title) => {
      const startFrame = Math.min(
        (starts[index] ?? 0) + frames(title.startMs),
        Math.max(0, filmEnd - 1),
      );
      return {
        durationFrames: Math.max(1, Math.min(frames(title.durationMs), filmEnd - startFrame)),
        startFrame,
        style: title.style,
        text: title.text,
      };
    }),
  );
  const titles = keepIds(
    newTitles,
    previous?.titles ?? [],
    [(title, old) => title.text === old.text, (title, old) => title.style === old.style],
    (index) => clipId("title", index),
  );

  const lines = draft.scenes.flatMap((scene, index) =>
    scene.voice.map(({ startMs, text }) => ({
      startFrame: (starts[index] ?? 0) + frames(startMs),
      text,
    })),
  );
  const spokenLines =
    context.voiceLanguage === "none" ? [] : lines.filter(({ text }) => text.trim() !== "");
  const oldScript: ReadonlyArray<VoiceLine> =
    previous?.voiceScript ??
    previous?.voice.map(({ path, ...line }) => ({
      ...line,
      recording: {
        path,
        voiceId: "legacy",
        durationMs: Math.max(1, Math.floor(framesToMs(line.durationFrames, frameRate))),
      },
    })) ??
    [];
  // Two lines can have the same text, so a recording is found by the ID of its line.
  const recordings = new Map(oldScript.map(({ id, recording }) => [id, recording]));
  const voiceScript = keepIds(
    spokenLines.toSorted((a, b) => a.startFrame - b.startFrame),
    oldScript,
    [(line, old) => line.text === old.text],
    (index) => clipId("line", index),
  ).map((line): VoiceLine => {
    const recording = recordings.get(line.id);
    return {
      ...line,
      ...(recording && { recording }),
      durationFrames: recording
        ? recordedFrames(recording, frameRate)
        : Math.max(1, frames((line.text.length / SPOKEN_CHARACTERS_PER_SECOND) * 1000)),
    };
  });

  const tempoBpm = Math.round(draft.music?.tempoBpm ?? 0);
  const musicBrief = draft.music && {
    description: draft.music.description,
    ...(tempoBpm > 0 && { tempoBpm }),
  };
  // Music was picked for its brief, so a changed brief means different music.
  const keepsMusic =
    previous?.musicBrief?.description === musicBrief?.description &&
    previous?.musicBrief?.tempoBpm === musicBrief?.tempoBpm;

  const music = keepsMusic ? (previous?.music ?? []) : [];
  const track = musicOf({ music });

  // A picture stays with its scene, wherever that scene has moved.
  const graphics = (previous?.scenes ?? []).flatMap((oldScene, oldIndex) => {
    const scene = scenes[draft.scenes.findIndex(({ id }) => id === sceneRef(oldIndex))];
    return (previous?.graphics ?? [])
      .filter(({ startFrame }) => startFrame >= oldScene.startFrame && startFrame < endOf(oldScene))
      .flatMap((graphic) => {
        const startFrame = (scene?.startFrame ?? 0) + graphic.startFrame - oldScene.startFrame;
        return scene && startFrame < endOf(scene)
          ? [
              {
                ...graphic,
                durationFrames: Math.min(graphic.durationFrames, filmEnd - startFrame),
                startFrame,
              },
            ]
          : [];
      });
  });

  return {
    createdAt: context.createdAt,
    ...(draft.fadeInFrames && { fadeInFrames: draft.fadeInFrames }),
    ...(draft.fadeOutFrames && { fadeOutFrames: draft.fadeOutFrames }),
    graphics,
    id: context.id,
    instruction: context.instruction,
    parentVersion: previous?.version ?? null,
    // The film may have a new length, and its music ends with it.
    music: track
      ? layMusic(track, filmEnd, frameRate)
      : music
          .filter(({ startFrame }) => startFrame < filmEnd)
          .map((clip) => ({
            ...clip,
            durationFrames: Math.min(clip.durationFrames, filmEnd - clip.startFrame),
          })),
    ...(musicBrief && { musicBrief }),
    scenes,
    titles,
    version,
    video: video.map((clip) => {
      const old = previous?.video.find((item) => item.id === clip.id);
      return {
        ...(old?.subject && { subject: old.subject }),
        ...(old?.readableText !== undefined && { readableText: old.readableText }),
        ...clip,
      };
    }),
    voice: layVoice(voiceScript, filmEnd, frameRate),
    voiceScript,
  };
};

/** Shows AI a finished cut in the form it writes itself. */
export const draftFromCut = (cut: Cut, footage: Footage, frameRate: FrameRate): Draft => {
  const refs = new Map([...footage].map(([ref, { id }]) => [id, ref]));
  const ms = (frames: number) => Math.round(framesToMs(frames, frameRate));
  const scenes = cut.scenes.length > 0 ? cut.scenes : [{ name: "Film", note: "", startFrame: 0 }];
  const inScene = <T extends { readonly startFrame: number }>(
    clips: ReadonlyArray<T>,
    index: number,
  ) =>
    clips
      .filter(
        ({ startFrame }) =>
          (index === 0 || startFrame >= (scenes[index]?.startFrame ?? 0)) &&
          startFrame < (scenes[index + 1]?.startFrame ?? Infinity),
      )
      .toSorted((a, b) => a.startFrame - b.startFrame);

  const lines: ReadonlyArray<Pick<VoiceLine, "startFrame" | "text">> = cut.voiceScript ?? cut.voice;

  return {
    fadeInFrames: cut.fadeInFrames ?? 0,
    fadeOutFrames: cut.fadeOutFrames ?? 0,
    music: cut.musicBrief
      ? {
          description: cut.musicBrief.description,
          tempoBpm: cut.musicBrief.tempoBpm ?? null,
        }
      : null,
    scenes: scenes.map(({ name, note, startFrame }, index) => ({
      id: sceneRef(index),
      // Existing graphics follow the scene locally. Never ask to generate them again.
      picture: null,
      name,
      note,
      shots: inScene(cut.video, index).map((clip) => ({
        durationMs: ms(clip.durationFrames),
        item: (refs.get(clip.assetId) ?? "missing") + (clip.livePart === "video" ? "-video" : ""),
        label: clip.label,
        startMs: clip.sourceInMs,
        framing: clip.framing ?? null,
        speedPercent: clip.speedPercent ?? null,
        transitionIn: clip.transitionIn ?? null,
        sound: clip.sound ?? null,
        colour: clip.colour ?? null,
        movement: clip.movement ?? null,
      })),
      titles: inScene(cut.titles, index).map((title) => ({
        durationMs: ms(title.durationFrames),
        startMs: ms(title.startFrame - startFrame),
        style: title.style,
        text: title.text,
      })),
      voice: inScene(lines, index).map((line) => ({
        startMs: ms(line.startFrame - startFrame),
        text: line.text,
      })),
    })),
  };
};

/** A blocking problem can't be rendered. The others only make a worse film. */
export type DraftProblem = {
  readonly blocking: boolean;
  readonly message: string;
  readonly missingHandle?: boolean;
};

const LENGTH_TOLERANCE = 0.1;
/** Two cuts from the same video closer than this look like a mistake. */
const SAME_SHOT_GAP_MS = 1000;

const seconds = (value: number) => `${Math.round(value * 10) / 10} s`;

/** Plans number shots from one, while chat addresses the zero-based indices in read_film. */
export function explainCutProblems(
  problems: ReadonlyArray<CutProblem>,
  { video, fadeInFrames, fadeOutFrames }: Pick<Cut, "video" | "fadeInFrames" | "fadeOutFrames">,
  footage: Footage,
  frameRate: FrameRate,
  mode: "plan" | "chat",
): Array<DraftProblem> {
  const indices = new Map(video.map((shot, index) => [shot.id, index]));
  const shot = (index: number) => (mode === "chat" ? `shot index ${index}` : `shot ${index + 1}`);
  const at = (frame: number) => seconds(framesToMs(frame, frameRate) / 1000);
  const explain = (problem: CutProblem): string => {
    const index = "id" in problem ? (indices.get(problem.id) ?? -1) : -1;
    switch (problem._tag) {
      case "MissingHandle":
        return `The transition needs ${problem.missingMs} ms more footage ${problem.side} ${shot(index)}. Shorten the transition or adjust the trim.`;
      case "TransitionOnFirstShot":
        return "The first shot cannot have an incoming transition. Use a film fade instead.";
      case "TransitionsOverlap": {
        const edges = [
          index === 0
            ? fadeInFrames && "opening fade"
            : video[index]?.transitionIn && `transition into ${shot(index)}`,
          index === video.length - 1
            ? fadeOutFrames && "closing fade"
            : video[index + 1]?.transitionIn && `transition into ${shot(index + 1)}`,
        ].filter(Boolean);
        return `The ${edges.join(" and ")} ${edges.length === 2 ? "overlap on" : "exceeds"} ${shot(index)} by ${Math.ceil(framesToMs(problem.excessFrames, frameRate))} ms. Shorten ${edges.length === 2 ? "one of them" : "it"}.`;
      }
      case "SoundFadesOverlap":
        return `Sound fades overlap by ${Math.ceil(framesToMs(problem.excessFrames, frameRate))} ms on ${shot(index)}. Shorten them.`;
      case "StillHasSound":
        return `The still at ${shot(index)} has no sound. Set sound to null.`;
      case "StillHasSpeed":
        return `The still at ${shot(index)} has no playback speed. Set speedPercent to null and trim its duration instead.`;
      case "EmptyFilm":
        return "The film has no shots.";
      case "GapInVideo":
        return `Nothing is on screen at ${at(problem.atFrame)}.`;
      case "OverlappingVideo":
        return `Two shots overlap at ${at(problem.atFrame)}.`;
      case "PastEndOfSource": {
        const [ref, source] = [...footage].find(([, asset]) => asset.id === problem.assetId) ?? [];
        return `A shot of ${ref} runs ${problem.overrunMs} ms past its end. startMs + durationMs × playback rate may be at most ${source?.durationMs}.`;
      }
      case "UnknownAsset":
        return mode === "plan"
          ? `There is no footage called "${problem.assetId}".`
          : "Use a reference from the available footage.";
    }
  };
  return problems.map((problem) => ({
    blocking: true,
    message: explain(problem),
    ...(problem._tag === "MissingHandle" && { missingHandle: true }),
  }));
}

export const findDraftProblems = (
  draft: Draft,
  cut: Cut,
  footage: Footage,
  frameRate: FrameRate,
  lengthSeconds?: Brief["lengthSeconds"],
): ReadonlyArray<DraftProblem> => {
  const assets = new Map([...footage.values()].map((asset) => [asset.id, asset]));
  const refs = new Map([...footage].map(([ref, { id }]) => [id, ref]));
  const at = (frame: number) => seconds(framesToMs(frame, frameRate) / 1000);

  const blocking = explainCutProblems(
    findCutProblems(cut, assets, frameRate),
    cut,
    footage,
    frameRate,
    "plan",
  );
  for (const scene of draft.scenes) {
    if (scene.shots.length === 0) {
      blocking.push({ blocking: true, message: `Scene "${scene.name}" has no shots.` });
    }
  }

  const other: Array<string> = [];
  const filmFrames = Math.max(0, ...cut.video.map(endOf));
  if (lengthSeconds !== undefined) {
    const length = framesToMs(filmFrames, frameRate) / 1000;
    if (Math.abs(length - lengthSeconds) > lengthSeconds * LENGTH_TOLERANCE) {
      other.push(`The film lasts ${seconds(length)} instead of ${seconds(lengthSeconds)}.`);
    }
  }
  for (const [index, clip] of cut.video.entries()) {
    const before = cut.video[index - 1];
    if (before?.assetId === clip.assetId) {
      const length = (shot: VideoClip) => sourceSpanMs(shot, frameRate);
      const gap = Math.max(
        clip.sourceInMs - before.sourceInMs - length(before),
        before.sourceInMs - clip.sourceInMs - length(clip),
      );
      if (assets.get(clip.assetId)?.durationMs === undefined || gap < SAME_SHOT_GAP_MS) {
        other.push(
          `The shots before and after the cut at ${at(clip.startFrame)} both show the same part of ${refs.get(clip.assetId)}.`,
        );
      }
    }
  }
  const script = cut.voiceScript ?? [];
  for (const [index, line] of script.entries()) {
    const limit = script[index + 1]?.startFrame ?? filmFrames;
    if (endOf(line) > limit) {
      other.push(
        `The voice line "${line.text}" needs ${at(line.durationFrames)}, but has only ${at(Math.max(0, limit - line.startFrame))}.`,
      );
    }
  }

  return [...blocking, ...other.map((message) => ({ blocking: false, message }))];
};
