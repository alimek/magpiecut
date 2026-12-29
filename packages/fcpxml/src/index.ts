import { basename, isAbsolute, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { pictureLayout, titlePlacement, handles, soundOf } from "@magpiecut/core";
import { Result } from "effect";
import type {
  AssetId,
  Cut,
  ExportFormat,
  GraphicClip,
  MusicClip,
  Project,
  ResolvedMedia,
  TitleClip,
  VideoClip,
  VoiceClip,
} from "@magpiecut/core";
import { frameTime, resolveConformDuration, retimedTime, sourceTime } from "./time.ts";
import { dip, dissolve, fades, transform, transition } from "./effects.ts";
import { escapeXml, tag } from "./xml.ts";

type Options = {
  readonly target: Extract<ExportFormat, "finalcut" | "davinci">;
  readonly projectFolder: string;
};
export type ExportError =
  | { readonly _tag: "MissingMedia"; readonly assetId: AssetId }
  | { readonly _tag: "InvalidPath"; readonly path: string }
  | { readonly _tag: "InvalidTimeline" };

type Connection = TitleClip | GraphicClip | MusicClip | VoiceClip;
type Placement = Pick<VideoClip, "startFrame" | "durationFrames">;
const byStart = (a: Placement, b: Placement) => a.startFrame - b.startFrame;
const end = (item: Placement) => item.startFrame + item.durationFrames;

// Reserve a separate range per role. Simultaneous clips need distinct lanes.

function group(items: ReadonlyArray<Connection>, first: number, direction: number) {
  const stops: Array<number> = [];
  const clips = items.toSorted(byStart).map((item) => {
    const free = stops.findIndex((stop) => stop <= item.startFrame);
    const slot = free < 0 ? stops.length : free;
    stops[slot] = end(item);
    return { item, lane: first + direction * slot };
  });
  return { clips, next: first + direction * Math.max(1, stops.length) };
}
function connections(cut: Cut) {
  const graphics = group(cut.graphics, 1, 1);
  const titles = group(cut.titles, graphics.next, 1);
  const voice = group(cut.voice, -1, -1);
  const music = group(cut.music, voice.next, -1);
  return [...graphics.clips, ...titles.clips, ...voice.clips, ...music.clips].toSorted((a, b) =>
    byStart(a.item, b.item),
  );
}

const basicTitle =
  ".../Titles.localized/Bumper:Opener.localized/Basic Title.localized/Basic Title.moti";

function title(
  item: TitleClip,
  placement: { lane: number; duration: string; offset: string },
  id: string,
  position: string | undefined,
) {
  const style = tag(
    "text-style-def",
    { id },
    tag("text-style", {
      font: "Helvetica",
      fontSize: item.style === "subtitle" ? 48 : 80,
      alignment: "center",
      fontColor: "1 1 1 1",
    }),
  );
  return tag(
    "title",
    { ...placement, ref: "basic", name: item.text },
    tag("text", {}, tag("text-style", { ref: id }, escapeXml(item.text))) +
      style +
      (position ? tag("adjust-transform", { position }) : ""),
  );
}

export function exportFcpxml(
  project: Project,
  cut: Cut,
  media: ReadonlyArray<ResolvedMedia>,
  { projectFolder, target }: Options,
): Result.Result<string, ExportError> {
  if (projectFolder.includes("\0") || !isAbsolute(projectFolder)) {
    return Result.fail({ _tag: "InvalidPath", path: projectFolder });
  }
  const film = project.frameRate;
  const time = (frames: number) => frameTime(frames, film);
  const davinci = target === "davinci";
  // A missing duration makes Resolve wrap each WAV in a one-frame compound.
  // Voice files can be trimmed and reused. Cover the longest use of each file.
  const audioFrames = new Map<string, number>();
  for (const clip of [...cut.voice, ...cut.music]) {
    const path = resolve(projectFolder, clip.path);
    audioFrames.set(path, Math.max(audioFrames.get(path) ?? 0, clip.durationFrames));
  }
  const sources = new Map(media.map((source) => [source.assetId, source]));
  const resources = [
    tag("format", {
      id: "film",
      width: project.width,
      height: project.height,
      frameDuration: time(1),
    }),
  ];
  if (cut.titles.length) {
    resources.push(tag("effect", { id: "basic", name: "Basic Title", uid: basicTitle }));
  }
  const movieRate = (source?: ResolvedMedia) =>
    source?.frameRate ?? (source?.durationMs ? film : undefined);
  const refs = new Map<string, string>();
  function asset(path: string, audio: boolean, source?: ResolvedMedia) {
    const cached = refs.get(path);
    if (cached) {
      return cached;
    }
    const id = `r${resources.length}`;
    refs.set(path, id);
    const format = audio ? undefined : `f${id}`;
    const ms = source?.durationMs;
    const rate = movieRate(source);
    const still = !audio && !rate;
    const duration = ms === undefined ? undefined : sourceTime(ms, rate ?? film);
    if (!audio) {
      resources.push(
        tag("format", {
          id: format,
          name: rate ? undefined : "FFVideoFormatRateUndefined",
          width: source?.width ?? project.width,
          height: source?.height ?? project.height,
          frameDuration: rate ? frameTime(1, rate) : undefined,
        }),
      );
    }
    resources.push(
      tag(
        "asset",
        {
          id,
          name: basename(path),
          format,
          start: "0s",
          duration: audio && davinci ? time(audioFrames.get(path) ?? 0) : still ? "0s" : duration,
          hasVideo: audio ? undefined : 1,
          videoSources: audio ? undefined : 1,
          hasAudio: audio || source?.hasAudio ? 1 : 0,
        },
        tag("media-rep", { kind: "original-media", src: pathToFileURL(path).href }),
      ),
    );
    return id;
  }

  const spine: Array<string> = [];
  const pending = connections(cut);
  let cursor = 0;
  let length = 0;
  const shots = cut.video.toSorted(byStart);
  if (shots.some((clip) => clip.transitionIn?.kind === "dissolve")) {
    resources.push(dissolve);
  }
  if (shots.some((clip) => clip.transitionIn && clip.transitionIn.kind !== "dissolve")) {
    resources.push(dip);
  }
  for (const [index, clip] of shots.entries()) {
    if (clip.startFrame !== length) {
      return Result.fail({ _tag: "InvalidTimeline" });
    }
    length = end(clip);
    const source = sources.get(clip.assetId);
    if (!source) {
      return Result.fail({ _tag: "MissingMedia", assetId: clip.assetId });
    }
    if (!source.path || source.path.includes("\0")) {
      return Result.fail({ _tag: "InvalidPath", path: source.path });
    }
    const ref = asset(resolve(projectFolder, source.path), false, source);
    const rate = movieRate(source);
    if (clip.transitionIn) {
      spine.push(transition(clip.transitionIn, clip.startFrame, time));
    }
    const clock = davinci ? film : rate;
    const { before, after } = handles(clip, shots[index + 1]);
    // With a retime, the adjusted local clock begins at the head of the
    // incoming handle. Connected titles and audio stay on film time.
    const mapped = rate && clip.speedPercent && clip.speedPercent !== 100;
    const local = (frame: number) =>
      mapped
        ? time(frame - clip.startFrame + before)
        : clock && rate
          ? sourceTime(clip.sourceInMs, clock, frame - clip.startFrame, film)
          : time(frame - clip.startFrame);
    const children: Array<string> = [];
    const span = clip.durationFrames + (mapped ? before + after : 0);
    const conform = davinci && rate && resolveConformDuration(span, rate, film);
    if (mapped && clip.speedPercent) {
      const { speedPercent } = clip;
      const point = (frame: number) =>
        tag("timept", {
          time: time(frame),
          value: retimedTime(clip.sourceInMs, frame - before, film, speedPercent, Boolean(conform)),
          interp: "linear",
        });
      children.push(tag("timeMap", { preservesPitch: 1 }, point(0) + point(span)));
    } else if (conform) {
      children.push(
        tag(
          "timeMap",
          {},
          tag("timept", { time: "0s", value: "0s", interp: "linear" }) +
            tag("timept", { time: time(span), value: conform, interp: "linear" }),
        ),
      );
    }
    const layout = pictureLayout(source, project, clip);
    children.push(
      tag("adjust-conform", { type: layout.mode }),
      transform(clip, layout, project.width / project.height, davinci, !rate, local),
    );
    const opacity = fades(
      "amount",
      index === 0 ? (cut.fadeInFrames ?? 0) : 0,
      index === shots.length - 1 ? (cut.fadeOutFrames ?? 0) : 0,
      time,
    );
    if (opacity) {
      children.push(tag("adjust-blend", {}, opacity));
    }
    if (source.hasAudio && clip.sound && !soundOf(clip).muted) {
      const { gainDb, fadeInFrames, fadeOutFrames } = clip.sound;
      children.push(
        tag(
          "adjust-volume",
          { amount: `${gainDb}dB` },
          fades("amount", fadeInFrames, fadeOutFrames, time),
        ),
      );
    }
    const markers: Array<string> = [];
    while (cursor < pending.length) {
      const connection = pending[cursor];
      if (!connection || connection.item.startFrame >= length) {
        break;
      }
      cursor += 1;
      const { item, lane } = connection;
      const placement = {
        lane,
        offset: local(item.startFrame),
        duration: time(item.durationFrames),
      };
      if ("style" in item) {
        const area = titlePlacement(layout);
        const position =
          area === "side"
            ? (-37 * project.width) / project.height + " 0"
            : area === "top"
              ? "0 40"
              : "0 -40";
        children.push(title(item, placement, `ts${cursor}`, davinci ? position : undefined));
        if (target === "davinci") {
          markers.push(
            tag("marker", {
              start: placement.offset,
              duration: time(1),
              value: item.text,
              note: item.style,
            }),
          );
        }
        continue;
      }
      const path = resolve(projectFolder, item.path);
      const inside = relative(projectFolder, path);
      if (
        item.path.includes("\0") ||
        isAbsolute(item.path) ||
        !inside ||
        inside === ".." ||
        inside.startsWith("../")
      ) {
        return Result.fail({ _tag: "InvalidPath", path: item.path });
      }
      const graphic = "label" in item;
      const music = "gainDb" in item;
      const volume = music ? tag("adjust-volume", { amount: `${item.gainDb}dB` }) : "";
      children.push(
        tag(
          graphic ? "video" : "asset-clip",
          {
            ...placement,
            ref: asset(path, !graphic),
            name: graphic ? item.label : music ? item.title : item.text,
            start: "0s",
            audioRole: graphic ? undefined : music ? "music" : "dialogue",
          },
          volume,
        ),
      );
    }
    spine.push(
      tag(
        rate ? "asset-clip" : "video",
        {
          ref,
          name: clip.label,
          srcEnable: rate && soundOf(clip).muted ? "video" : undefined,
          offset: time(clip.startFrame),
          start: local(clip.startFrame),
          duration: time(clip.durationFrames),
        },
        children.join("") + markers.join(""),
      ),
    );
  }
  if (!length || pending.some(({ item }) => end(item) > length)) {
    return Result.fail({ _tag: "InvalidTimeline" });
  }
  const sequence = tag(
    "sequence",
    { format: "film", duration: time(length), tcStart: "0s" },
    tag("spine", {}, spine.join("\n")),
  );
  const timeline = tag("project", { name: project.name }, sequence);
  const root = tag(
    "fcpxml",
    { version: "1.10" },
    tag("resources", {}, resources.join("\n")) +
      (davinci ? tag("library", {}, tag("event", { name: project.name }, timeline)) : timeline),
  );
  return Result.succeed(`<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE fcpxml>\n${root}\n`);
}
