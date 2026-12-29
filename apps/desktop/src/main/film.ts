import { randomUUID } from "node:crypto";
import { mkdir, mkdtemp, realpath, writeFile } from "node:fs/promises";
import { join, sep } from "node:path";
import { AssetId } from "@magpiecut/core";
import type { Cut, ExportFormat, Project, MediaAsset, ResolvedMedia } from "@magpiecut/core";
import { exportFcpxml } from "@magpiecut/fcpxml";
import type { MediaLibrary } from "@magpiecut/photos";
import {
  computeCutDurationFrames,
  makeFilmRenderer,
  prepareBrowser,
  resolveGeneratedMediaPath,
} from "@magpiecut/render";
import { Effect, Option, Result, Stream } from "effect";
import type { Publish, Report } from "./jobs";
import { io, opaque, publicCut } from "./storage";

export function prepareCut(cut: Cut) {
  const end = computeCutDurationFrames(cut);
  const truncatedVoiceIds = (cut.voiceScript ?? cut.voice)
    .filter((line) => line.startFrame + line.durationFrames > end)
    .map((line) => line.id);
  const voice = cut.voice
    .filter((line) => line.startFrame < end)
    .map((line) => ({
      ...line,
      durationFrames: Math.min(line.durationFrames, end - line.startFrame),
    }));
  const video = cut.video.map((clip) =>
    clip.livePart === "video" ? { ...clip, assetId: AssetId.make(clip.assetId + "-video") } : clip,
  );
  return { cut: { ...cut, voice, video }, truncatedVoiceIds };
}
type Film = { project: Project; cut: Cut; assets: ReadonlyArray<MediaAsset>; directory: string };
const format = ({ width, height, brief, frameRate }: Project) => ({
  width,
  height,
  aspectRatio: brief.aspectRatio,
  frameRate,
});

export function films(
  library: MediaLibrary["Service"],
  scratch: string,
  resources: string,
  binariesDirectory: string,
  url: (file: string) => string,
) {
  const folders = new Map<string, string>();
  const resolve = Effect.fnUntraced(function* (film: Film, output?: string, report?: Report) {
    const { assets, directory } = film;
    const { cut } = prepareCut(film.cut);
    const used = new Set(cut.video.map((clip) => clip.assetId));
    const media: Array<ResolvedMedia> = [];
    for (const [index, asset] of assets.entries()) {
      const { id, width, height, durationMs } = asset;
      const moving = AssetId.make(id + "-video");
      if (!output) {
        if (asset.source._tag === "Disk" && asset.kind === "video") {
          media.push({
            assetId: id,
            width,
            height,
            path: asset.source.path,
            hasAudio: true,
            ...(durationMs !== undefined && { durationMs }),
          });
          continue;
        }
        if (asset.kind !== "video" && used.has(id)) {
          const preview = yield* library.writePreview(asset, join(scratch, randomUUID() + ".jpg"), {
            maxPixels: 1920,
          });
          media.push({ ...preview, assetId: id, hasAudio: false });
          if (!used.has(moving)) {
            continue;
          }
        }
        if (asset.availability === "cloudOnly") {
          return yield* Effect.fail("NotOnThisMac" as const);
        }
      }
      const folder = join(output ?? scratch, randomUUID());
      const needStill = used.has(id) && !media.some((item) => item.assetId === id);
      const needVideo = used.has(moving);
      const part =
        asset.kind !== "livePhoto" || (needStill && needVideo)
          ? undefined
          : needStill
            ? "photo"
            : "video";
      const last = yield* library.copyOriginal(asset, folder, part).pipe(
        Stream.tap((event) =>
          Effect.sync(() => {
            if (event._tag === "Progress") {
              report?.("copying", index + event.fraction, assets.length);
            }
          }),
        ),
        Stream.runLast,
      );
      if (Option.isNone(last) || last.value._tag !== "Copied") {
        return yield* Effect.fail("MediaGone" as const);
      }
      if (needStill) {
        media.push(last.value.media);
      }
      if (needVideo) {
        const video = part === "video" ? last.value.media : last.value.pairedVideo;
        if (!video) {
          return yield* Effect.fail("MediaGone" as const);
        }
        media.push({ ...video, assetId: moving });
      }
      report?.("copying", index + 1, assets.length);
    }
    const generated = new Map<string, string>();
    for (const clip of [...cut.graphics, ...cut.music, ...cut.voice]) {
      const file = yield* resolveGeneratedMediaPath(directory, clip.path);
      const actual = yield* io(() => realpath(file));
      if (!actual.startsWith((yield* io(() => realpath(directory))) + sep)) {
        return yield* Effect.fail("DamagedFile" as const);
      }
      generated.set(clip.path, actual);
    }
    return { cut, media, generated };
  });
  const preview = Effect.fnUntraced(function* (film: Film) {
    const { cut, media, generated } = yield* resolve(film);
    return {
      ...format(film.project),
      cut: publicCut(cut),
      media: media.map((item) => ({ ...item, path: item.assetId })),
      mediaUrls: {
        assets: Object.fromEntries(media.map((item) => [item.assetId, url(item.path)])),
        generated: Object.fromEntries(
          [...generated].map(([key, path]) => [opaque(key), url(path)]),
        ),
      },
    };
  });
  const run = Effect.fnUntraced(function* (
    film: Film,
    formats: ReadonlyArray<ExportFormat>,
    report: Report,
    publish: Publish,
  ) {
    const { directory, project } = film;
    const output = yield* io(async () => {
      await mkdir(directory, { recursive: true });
      return mkdtemp(join(directory, "Export-v" + film.cut.version + "-"));
    });
    report("copying", 0, film.assets.length);
    const { cut, media } = yield* resolve(film, join(output, "Media"), report);
    const files: Array<string> = [];
    for (const target of new Set(formats)) {
      const name = "Film-v" + cut.version + (target === "mp4" ? ".mp4" : "-" + target + ".fcpxml");
      const outputPath = join(output, name);
      if (target === "mp4") {
        report("browser", 0, 1);
        const browserExecutable = yield* prepareBrowser((done, total) =>
          report("browser", done, total),
        );
        const renderer = makeFilmRenderer({
          serveUrl: join(resources, "composition"),
          binariesDirectory,
          browserExecutable,
        });
        yield* renderer
          .renderCut({
            ...format(project),
            cut,
            media,
            outputPath,
            projectDir: directory,
            onProgress: (p) => report(p.stage, p.progress, 1),
          })
          .pipe(Effect.mapError(() => "RenderFailed" as const));
      } else {
        report("timeline", 0, 1);
        const xml = exportFcpxml(project, cut, media, { target, projectFolder: directory });
        if (Result.isFailure(xml)) {
          return yield* Effect.fail("TimelineFailed" as const);
        }
        yield* io(() => writeFile(outputPath, xml.success, { flag: "wx" }));
        report("timeline", 1, 1);
      }
      files.push(name);
    }
    const folderId = randomUUID();
    folders.set(folderId, output);
    publish({ _tag: "Exported", folderId, files });
  });
  return { folders, preview, run };
}
