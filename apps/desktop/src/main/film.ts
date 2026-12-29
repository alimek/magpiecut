import { randomUUID } from "node:crypto";
import { constants } from "node:fs";
import {
  copyFile,
  lstat,
  mkdir,
  mkdtemp,
  readdir,
  rename,
  rm,
  realpath,
  writeFile,
} from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join, relative, sep } from "node:path";
import { AssetId, narrationUse, filmUse } from "@magpiecut/core";
import type {
  Cut,
  ExportOptions,
  LostFootage,
  Project,
  MediaAsset,
  ResolvedMedia,
} from "@magpiecut/core";
import { exportFcpxml } from "@magpiecut/fcpxml";
import type { MediaLibrary } from "@magpiecut/photos";
import {
  computeCutDurationFrames,
  makeFilmRenderer,
  prepareBrowser,
  resolveGeneratedMediaPath,
} from "@magpiecut/render";
import { Effect, Option, Result, Stream } from "effect";
import { recordError } from "./error-log";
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
const urlPlaceholder = "magpie-media://placeholder/video";
const urlLost = "magpie-media://placeholder/lost";
const format = ({ width, height, brief, frameRate }: Project) => ({
  width,
  height,
  aspectRatio: brief.aspectRatio,
  frameRate,
});

export const safeName = (name: string) =>
  Array.from(
    name
      .replaceAll(/[\p{Cc}/\\:]/gu, "-")
      .trim()
      .replace(/^\.+/u, ""),
  )
    .slice(0, 60)
    .join("") || "Film";

export const exportFileName = (
  filmName: string,
  version: number,
  target: ExportOptions["formats"][number],
): string => {
  const base = `${safeName(filmName)} v${version}`;
  if (target === "mp4") {
    return `${base}.mp4`;
  }
  return target === "davinci" ? `${base} (DaVinci).fcpxml` : `${base} (Final Cut).fcpxml`;
};
/** "Trip v2", then "Trip v2 2" when that version has been exported before. */
export function exportFolderName(
  filmName: string,
  version: number,
  taken: ReadonlyArray<string>,
): string {
  const base = `${safeName(filmName)} v${version}`;
  // Disks on a Mac usually don't tell letter case apart.
  const names = new Set(taken.map((name) => name.normalize().toLowerCase()));
  let name = base;
  for (let copy = 2; names.has(name.normalize().toLowerCase()); copy += 1) {
    name = `${base} ${copy}`;
  }
  return name;
}
export type ExportOffer = {
  id: Project["id"];
  version: number;
  token: string;
  downloads: ReadonlySet<AssetId>;
};
/** A count alone cannot identify which originals the person agreed to download. */
export function approvedDownloads(
  offer: ExportOffer | undefined,
  id: Project["id"],
  version: number,
  token: string | undefined,
) {
  return offer && offer.id === id && offer.version === version && offer.token === token
    ? offer.downloads
    : undefined;
}
export function films(
  library: MediaLibrary["Service"],
  scratch: string,
  resources: string,
  movies: string,
  binariesDirectory: string,
  url: (file: string, diskId?: AssetId) => string,
  checkFile: (id: AssetId) => Effect.Effect<void, "MediaGone" | "MediaChanged">,
) {
  const prepared = new Map<AssetId, ResolvedMedia>();
  const folders = new Map<string, string>();
  const resolve = Effect.fnUntraced(function* (
    film: Film,
    output?: string,
    report?: Report,
    downloads?: ReadonlySet<AssetId>,
  ) {
    const { assets, directory } = film;
    const { cut } = prepareCut(film.cut);
    const used = new Set(cut.video.map((clip) => clip.assetId));
    const media: Array<ResolvedMedia> = [];
    const missingAssetIds = new Set<AssetId>();
    const preparing = !output && report !== undefined;
    const stage = preparing ? "downloading" : "copying";
    for (const [index, asset] of assets.entries()) {
      const { id, width, height, durationMs } = asset;
      const moving = AssetId.make(id + "-video");
      const playback = used.has(moving) ? moving : id;
      const first = media.length;
      if (!output && !preparing) {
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
          const downloaded = prepared.get(id);
          const preview = yield* library
            .writePreview(
              downloaded ? { ...asset, source: { _tag: "Disk", path: downloaded.path } } : asset,
              join(scratch, randomUUID() + ".jpg"),
              {
                maxPixels: 1920,
              },
            )
            .pipe(
              Effect.catch((error) =>
                asset.availability === "cloudOnly" && !downloaded && error._tag === "NotOnThisMac"
                  ? Effect.succeed({ width, height, path: "" })
                  : Effect.fail(error),
              ),
            );
          if (!preview.path) {
            missingAssetIds.add(id);
          }
          media.push({ ...preview, assetId: id, hasAudio: false });
          if (!used.has(moving)) {
            continue;
          }
        }
        const cached = prepared.get(playback);
        if (cached) {
          media.push(cached);
          continue;
        }
        if (asset.availability === "cloudOnly") {
          missingAssetIds.add(id);
          const poster = yield* library
            .writePreview(asset, join(scratch, randomUUID() + ".jpg"), { maxPixels: 1920 })
            .pipe(Effect.orElseSucceed(() => ({ width, height, path: "" })));
          media.push({ ...poster, assetId: playback, hasAudio: false });
          continue;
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
      const last = yield* library
        .copyOriginal(asset, folder, part, preparing || downloads?.has(id) === true)
        .pipe(
          Stream.tap((event) =>
            Effect.sync(() => {
              if (event._tag === "Progress") {
                report?.(stage, index + event.fraction, assets.length);
              }
            }),
          ),
          Stream.runLast,
        );
      if (Option.isNone(last) || last.value._tag !== "Copied") {
        return yield* Effect.fail("MediaGone" as const);
      }
      yield* checkFile(id);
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
      if (preparing) {
        for (const item of media.slice(first)) {
          prepared.set(item.assetId, item);
        }
      }
      report?.(stage, index + 1, assets.length);
    }
    const generated = new Map<string, string>();
    for (const clip of [
      ...cut.graphics,
      ...cut.music,
      ...cut.voice,
      ...(output ? [] : (cut.voiceScript ?? []).flatMap((line) => line.recording ?? [])),
    ]) {
      const file = yield* resolveGeneratedMediaPath(directory, clip.path);
      const actual = yield* io(() => realpath(file));
      if (!actual.startsWith((yield* io(() => realpath(directory))) + sep)) {
        return yield* Effect.fail("DamagedFile" as const);
      }
      generated.set(clip.path, actual);
    }
    return { cut, media, generated, missingAssetIds: [...missingAssetIds] };
  });
  let offered: { cut: Cut["id"]; project: Project["id"]; ids: ReadonlySet<AssetId> } | undefined;
  const preview = Effect.fnUntraced(function* (film: Film, lost: ReadonlyArray<LostFootage>) {
    const { cut, media, generated, missingAssetIds } = yield* resolve(film);
    const { width, height } = film.project;
    const lostMedia = lost.flatMap(({ assetId }) =>
      [assetId, AssetId.make(assetId + "-video")].map((id) => ({ assetId: id, width, height })),
    );
    offered = { cut: film.cut.id, project: film.project.id, ids: new Set(missingAssetIds) };
    return {
      ...format(film.project),
      missingAssetIds,
      lost,
      cut: publicCut(cut),
      media: [
        ...media.map((item) => ({ ...item, path: item.assetId })),
        ...lostMedia.map((item) => ({ ...item, path: item.assetId, hasAudio: false })),
      ],
      mediaUrls: {
        assets: {
          ...Object.fromEntries(
            media.map((item) => [
              item.assetId,
              item.path ? url(item.path, item.assetId) : urlPlaceholder,
            ]),
          ),
          ...Object.fromEntries(lostMedia.map((item) => [item.assetId, urlLost])),
        },
        generated: Object.fromEntries(
          [...generated].map(([key, path]) => [opaque(key), url(path)]),
        ),
      },
    };
  });
  const run = Effect.fnUntraced(function* (
    film: Film,
    { formats, resolution, codec }: ExportOptions,
    report: Report,
    publish: Publish,
    downloads?: ReadonlySet<AssetId>,
  ) {
    const scale = resolution === "2160p" ? 2 : 1;
    const project = {
      ...film.project,
      width: film.project.width * scale,
      height: film.project.height * scale,
    };
    const destination = join(movies, "MagpieCut", safeName(project.name));
    const { finalFolder, output } = yield* Effect.acquireRelease(
      io(async () => {
        for (const folder of [dirname(destination), destination]) {
          await mkdir(folder, { recursive: true });
          if (!(await lstat(folder)).isDirectory()) {
            throw new Error("Invalid destination");
          }
        }
        // One export runs at a time, so these are left from a crash. They hold copies of originals.
        const taken = await readdir(destination);
        for (const name of taken) {
          if (name.startsWith(".export-")) {
            await rm(join(destination, name), { recursive: true, force: true });
          }
        }
        return {
          finalFolder: join(
            destination,
            exportFolderName(film.project.name, film.cut.version, taken),
          ),
          output: await mkdtemp(join(destination, ".export-")),
        };
      }),
      ({ output: folder }) => Effect.promise(() => rm(folder, { recursive: true, force: true })),
    );
    report("copying", 0, film.assets.length);
    const { cut, media, generated } = yield* resolve(
      film,
      join(output, "Media"),
      report,
      downloads,
    );
    for (const [key, path] of generated) {
      const target = yield* resolveGeneratedMediaPath(output, key);
      yield* io(async () => {
        await mkdir(dirname(target), { recursive: true });
        await copyFile(path, target, constants.COPYFILE_EXCL);
      });
    }
    const files: Array<string> = [];
    for (const target of new Set(formats)) {
      const name = exportFileName(project.name, cut.version, target);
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
            codec,
            cut,
            media,
            outputPath,
            projectDir: output,
            onProgress: (p) => report(p.stage, p.progress, 1),
          })
          .pipe(
            Effect.tapError((error) => Effect.sync(() => recordError("render", error))),
            Effect.mapError(() => "RenderFailed" as const),
          );
      } else {
        report("timeline", 0, 1);
        // Timelines must point to the published paths, never the temporary folder.
        const published = media.map((item) => ({
          ...item,
          path: join(finalFolder, relative(output, item.path)),
        }));
        const xml = exportFcpxml(project, cut, published, { target, projectFolder: finalFolder });
        if (Result.isFailure(xml)) {
          recordError("timeline", xml.failure);
          return yield* Effect.fail("TimelineFailed" as const);
        }
        yield* io(() => writeFile(outputPath, xml.success, { flag: "wx" }));
        report("timeline", 1, 1);
      }
      files.push(name);
    }
    if (!formats.some((target) => target !== "mp4")) {
      // Only a timeline needs the copies of originals. They can take many gigabytes.
      yield* io(async () => {
        for (const name of await readdir(output)) {
          if (!files.includes(name)) {
            await rm(join(output, name), { recursive: true, force: true });
          }
        }
      });
    }
    yield* Effect.uninterruptible(io(() => rename(output, finalFolder)));
    const folderId = randomUUID();
    folders.set(folderId, finalFolder);
    const home = homedir();
    const folderPath = finalFolder.startsWith(home + sep)
      ? "~" + finalFolder.slice(home.length)
      : finalFolder;
    publish({
      _tag: "Exported",
      folderId,
      folderPath,
      files,
      narration: narrationUse(cut),
      use: filmUse(cut),
    });
  }, Effect.scoped);
  const prepare = Effect.fnUntraced(function* (film: Film, report: Report) {
    const offer = offered;
    if (!offer || offer.cut !== film.cut.id || offer.project !== film.project.id) {
      return yield* Effect.fail("InvalidRequest" as const);
    }
    const assets = film.assets.filter(
      (item) => item.availability === "cloudOnly" && offer.ids.has(item.id),
    );
    report("downloading", 0, assets.length);
    yield* resolve({ ...film, assets }, undefined, report);
  });
  const recording = Effect.fnUntraced(function* (directory: string, path: string) {
    const actual = yield* io(() => realpath(join(directory, path)));
    if (
      !actual.startsWith((yield* io(() => realpath(join(directory, "voice")))) + sep) ||
      !actual.startsWith((yield* io(() => realpath(directory))) + sep)
    ) {
      return yield* Effect.fail("DamagedFile" as const);
    }
    return url(actual);
  });
  return { folders, preview, run, prepare, recording };
}
