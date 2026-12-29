import {
  ClipId,
  CutId,
  editCut,
  filmLengthFrames,
  findCutProblems,
  framesToMs,
  layMusic,
  layVoice,
  msToFrames,
  musicOf,
} from "@magpiecut/core";
import type { Cut, CutEdit, FilmChange, VoiceLine } from "@magpiecut/core";
import { Result } from "effect";
import type { DraftContext } from "../draft.ts";

export function filmView(cut: Cut | undefined, context: DraftContext) {
  if (!cut) {
    return { shots: [] };
  }
  const refs = new Map([...context.footage].map(([ref, asset]) => [asset.id, ref]));
  const ms = (frames: number) => Math.round(framesToMs(frames, context.frameRate));
  return {
    durationMs: ms(filmLengthFrames(cut)),
    shots: cut.video.map((shot, index) => ({
      index,
      item: (refs.get(shot.assetId) ?? "missing") + (shot.livePart === "video" ? "-video" : ""),
      label: shot.label,
      framing: shot.framing,
      startMs: shot.sourceInMs,
      durationMs: ms(shot.durationFrames),
      atMs: ms(shot.startFrame),
    })),
    titles: cut.titles.map(({ style, text, startFrame, durationFrames }) => ({
      style,
      text,
      startMs: ms(startFrame),
      durationMs: ms(durationFrames),
    })),
    voice: (cut.voiceScript ?? cut.voice).map(({ text, startFrame }) => ({
      text,
      startMs: ms(startFrame),
    })),
    music: cut.musicBrief ?? null,
    scenes: cut.scenes.map(({ name, note, startFrame }) => ({
      name,
      note,
      startMs: ms(startFrame),
    })),
  };
}

/** Intermediate versions exist only inside this call. Discard them all on the first invalid change. */
export function applyChanges(
  context: DraftContext,
  current: Cut | undefined,
  changes: ReadonlyArray<FilmChange>,
  batch: number,
): Cut | string {
  const { id, instruction, frameRate, version, createdAt, previous, footage } = context;
  const assets = new Map([...footage.values()].map((asset) => [asset.id, asset]));
  const frames = (ms: number) => msToFrames(ms, frameRate);
  const duration = (ms: number) => Math.max(1, frames(ms));
  let cut: Cut = current ?? {
    id,
    createdAt,
    instruction,
    version,
    video: [],
    titles: [],
    voice: [],
    graphics: [],
    scenes: [],
    music: [],
  };
  for (const [step, change] of changes.entries()) {
    const key = `v${version}-chat-${batch}-${step}`;
    const length = filmLengthFrames(cut);
    if (change._tag === "music") {
      const { musicBrief, ...rest } = cut;
      const brief = change.brief;
      if (
        musicBrief?.description !== brief?.description ||
        musicBrief?.tempoBpm !== brief?.tempoBpm ||
        !brief
      ) {
        cut = { ...rest, music: [], ...(brief && { musicBrief: brief }) };
      }
      continue;
    }
    if (change._tag === "titles") {
      const titles = change.titles.map(({ style, text, startMs, durationMs }, i) => ({
        id: ClipId.make(key + "-title-" + i),
        style,
        text,
        startFrame: frames(startMs),
        durationFrames: duration(durationMs),
      }));
      if (titles.some((title) => title.startFrame + title.durationFrames > length)) {
        return "Keep titles within the film. Add the shots first.";
      }
      cut = { ...cut, titles };
      continue;
    }
    if (change._tag === "voice") {
      if (change.lines.length && context.voiceLanguage === "none") {
        return "Voice-over is off in the film settings.";
      }
      const free = new Set(cut.voiceScript);
      const voiceScript = change.lines.map(({ text, startMs }, i): VoiceLine => {
        const old = [...free].find((line) => line.text === text);
        if (old) {
          free.delete(old);
          return { ...old, startFrame: frames(startMs) };
        }
        return {
          id: ClipId.make(key + "-line-" + i),
          text,
          startFrame: frames(startMs),
          durationFrames: duration((text.length * 1000) / 15),
        };
      });
      if (voiceScript.some((line) => line.startFrame >= length)) {
        return "Start voice lines inside the film.";
      }
      cut = { ...cut, voiceScript };
      continue;
    }
    const clip = cut.video[change.index ?? -1];
    let edit: CutEdit;
    if (change._tag === "add" || change._tag === "replace") {
      const moving = change.item.endsWith("-video");
      const asset = footage.get(moving ? change.item.slice(0, -6) : change.item);
      if (!asset || (moving && asset.kind !== "livePhoto")) {
        return "Unknown item. Use a reference from search_library.";
      }
      if (!moving && asset.kind !== "video" && change.startMs) {
        return "A photo starts at 0 ms.";
      }
      const note = context.descriptions.get(asset.id);
      const source = {
        assetId: asset.id,
        label: change.label,
        sourceInMs: change.startMs,
        ...(change.framing && { framing: change.framing }),
        ...(asset.kind === "livePhoto" && {
          livePart: moving ? ("video" as const) : ("photo" as const),
        }),
        ...(note?.subject && { subject: note.subject }),
        ...(note?.readableText !== undefined && { readableText: note.readableText }),
      };
      if (change._tag === "add") {
        edit = {
          _tag: "Insert",
          index: change.index ?? cut.video.length,
          clip: { ...source, id: ClipId.make(key), durationFrames: duration(change.durationMs) },
        };
      } else {
        if (!clip) {
          return "Unknown shot index. Check read_film.";
        }
        edit = { _tag: "Replace", id: clip.id, source };
      }
    } else {
      if (!clip) {
        return "Unknown shot index. Check read_film.";
      }
      switch (change._tag) {
        case "move":
          edit = { _tag: "Move", id: clip.id, index: change.to };
          break;
        case "trim":
          edit = {
            _tag: "Trim",
            id: clip.id,
            sourceInMs: change.startMs,
            durationFrames: duration(change.durationMs),
          };
          break;
        case "remove":
          edit = { _tag: "Remove", id: clip.id };
          break;
      }
    }
    const result = editCut(cut, edit, {
      assets,
      frameRate,
      createdAt,
      instruction,
      id: CutId.make(key),
    });
    if (Result.isFailure(result)) {
      return `Change ${step + 1} failed. Check index, source duration and that a shot remains.`;
    }
    cut = result.success;
  }
  const length = filmLengthFrames(cut);
  if (findCutProblems(cut, assets, frameRate).length) {
    return "Use at least one valid shot from this film's footage.";
  }
  if (
    length > frames(3_600_000) ||
    cut.video.length + cut.titles.length + (cut.voiceScript ?? cut.voice).length > 3000
  ) {
    return "Keep the film under one hour and 3000 clips.";
  }
  const track = musicOf(cut);
  return {
    ...cut,
    id,
    createdAt,
    instruction,
    version,
    manual: false,
    parentVersion: previous?.version ?? null,
    scenes: cut.scenes.length
      ? cut.scenes
      : [
          {
            id: ClipId.make("film"),
            name: "Film",
            note: "",
            startFrame: 0,
            durationFrames: length,
          },
        ],
    music: track ? layMusic(track, length, frameRate) : cut.music,
    voice: cut.voiceScript ? layVoice(cut.voiceScript, length, frameRate) : cut.voice,
  };
}
