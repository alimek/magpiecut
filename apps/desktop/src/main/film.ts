import { randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { copyFile, mkdir, readdir, rename, rm, realpath, writeFile } from "node:fs/promises";
import { basename, dirname, join, relative, sep } from "node:path";
import { AudioProvider } from "@magpiecut/audio";
import {
  AssetId,
  exportSize,
  fitToSource,
  sourceRange,
  narrationUse,
  filmUse,
} from "@magpiecut/core";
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
import { Effect, Option, Result, Schema as S, Stream } from "effect";
import { recordError } from "./error-log";
import { shownPath } from "./export-folder";
import type { ExportFolder } from "./export-folder";
import type { Publish, Report } from "./jobs";
import { unfinishedExport } from "./leftovers";
import type { media as mediaSource } from "./media";
import { io, opaque, publicCut, read, save } from "./storage";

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
    clip.livePart === "video" ? { ...clip, assetId: movingId(clip.assetId) } : clip,
  );
  return { cut: { ...cut, voice, video }, truncatedVoiceIds };
}
/** Fits the moving Live Photos whose length is known by now. */
function fitMoving(
  cut: Cut,
  lengths: ReadonlyMap<AssetId, number>,
  frameRate: Project["frameRate"],
  slowestPercent: number,
): Cut {
  const shots = cut.video.toSorted((a, b) => a.startFrame - b.startFrame);
  const video = shots.map((clip, index) => {
    const length = clip.livePart === "video" ? lengths.get(clip.assetId) : undefined;
    return length === undefined
      ? clip
      : fitToSource(clip, shots[index + 1], frameRate, length, slowestPercent);
  });
  return { ...cut, video };
}
type Film = { project: Project; cut: Cut; assets: ReadonlyArray<MediaAsset>; directory: string };
const urlPlaceholder = "magpie-media://placeholder/video";
const urlLost = "magpie-media://placeholder/lost";
const Levels = S.Array(S.Int);
/** Photos doesn't tell how long the moving part is. The player only has to know that it moves. */
const LIVE_PHOTO_MS = 3000;
/** The slowest speed a cut can hold, and the slowest that still moves when a film is made. */
const SLOWEST_SHOWN = 25;
const SLOWEST_MADE = 7;
const movingId = (id: AssetId) => AssetId.make(id + "-video");
const generatedClips = (cut: Cut) => [...cut.graphics, ...cut.music, ...cut.voice];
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
/** The person needs the name of the file: only they can repair it or leave it out. */
const unreadable = (filenames: ReadonlyArray<string>, message: string) => ({
  _tag: "MediaUnreadable" as const,
  filenames,
  message,
});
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
  home: string,
  exportFolder: ExportFolder,
  binariesDirectory: string,
  { url, lazyUrl }: Pick<ReturnType<typeof mediaSource>, "url" | "lazyUrl">,
  checkFile: (id: AssetId) => Effect.Effect<void, "MediaGone" | "MediaChanged">,
) {
  const prepared = new Map<AssetId, ResolvedMedia>();
  /** How long the moving parts of Live Photos are, known once they are copied. */
  const movingLengths = new Map<AssetId, number>();
  /** Items in iCloud that Photos has shown to have a picture on this Mac. */
  const pictured = new Set<AssetId>();
  const folders = new Map<string, string>();
  /** Full copies of what the film uses, for an export or for shots that are only in iCloud. */
  const copy = Effect.fnUntraced(function* (
    { cut, assets }: Pick<Film, "cut" | "assets">,
    folder: string,
    stage: "copying" | "downloading",
    report: Report,
    downloads: ReadonlySet<AssetId> | undefined,
  ) {
    const used = new Set(cut.video.map((clip) => clip.assetId));
    const media: Array<ResolvedMedia> = [];
    for (const [index, asset] of assets.entries()) {
      const moving = movingId(asset.id);
      const needStill = used.has(asset.id);
      const needVideo = used.has(moving);
      const part =
        asset.kind !== "livePhoto" || (needStill && needVideo)
          ? undefined
          : needStill
            ? "photo"
            : "video";
      const copied = yield* copyOne(asset, join(folder, randomUUID()), part, {
        allowDownload: downloads?.has(asset.id) === true,
        onProgress: (fraction) => report(stage, index + fraction, assets.length),
      }).pipe(
        Effect.catchTag("MediaUnreadable", ({ message }) =>
          Effect.fail(unreadable([asset.filename], message)),
        ),
      );
      yield* checkFile(asset.id);
      if (needStill) {
        media.push(copied.media);
      }
      if (needVideo) {
        const video = part === "video" ? copied.media : copied.pairedVideo;
        if (!video) {
          return yield* Effect.fail("MediaGone" as const);
        }
        media.push({ ...video, assetId: moving });
      }
      report(stage, index + 1, assets.length);
    }
    return media;
  });
  const copyOne = Effect.fnUntraced(function* (
    asset: MediaAsset,
    folder: string,
    part: "photo" | "video" | undefined,
    options?: { allowDownload: boolean; onProgress: (fraction: number) => void },
  ) {
    const last = yield* library.copyOriginal(asset, folder, part, options?.allowDownload).pipe(
      Stream.tap((event) =>
        Effect.sync(() => {
          if (event._tag === "Progress") {
            options?.onProgress(event.fraction);
          }
        }),
      ),
      Stream.runLast,
    );
    if (Option.isNone(last) || last.value._tag !== "Copied") {
      return yield* Effect.fail("MediaGone" as const);
    }
    const moving = part === "video" ? last.value.media : last.value.pairedVideo;
    if (asset.kind === "livePhoto" && moving?.durationMs) {
      movingLengths.set(movingId(asset.id), moving.durationMs);
    }
    return last.value;
  });
  /** The film's own pictures and sounds. Nothing outside its folder is ever opened. */
  const findGenerated = Effect.fnUntraced(function* (
    directory: string,
    clips: ReadonlyArray<{ readonly path: string }>,
  ) {
    const generated = new Map<string, string>();
    for (const { path } of clips) {
      if (generated.has(path)) {
        continue;
      }
      const file = yield* resolveGeneratedMediaPath(directory, path);
      const actual = yield* io(() => realpath(file));
      if (!actual.startsWith((yield* io(() => realpath(directory))) + sep)) {
        return yield* Effect.fail("DamagedFile" as const);
      }
      generated.set(path, actual);
    }
    return generated;
  });
  const still = (asset: MediaAsset) => {
    const downloaded = prepared.get(asset.id);
    const source: MediaAsset = downloaded
      ? { ...asset, source: { _tag: "Disk", path: downloaded.path } }
      : asset;
    const name = "still:" + (downloaded?.path ?? asset.id);
    const make = Effect.suspend(() =>
      library.writePreview(source, join(scratch, randomUUID() + ".jpg"), { maxPixels: 1920 }),
    ).pipe(Effect.map(({ path }) => path));
    return lazyUrl(name, make, asset.id);
  };
  const needsDownload = ({ availability, id }: MediaAsset) =>
    availability === "cloudOnly" && !prepared.has(id) && !pictured.has(id);
  /**
   * What the player shows for an item. Pictures and copies are made when the player reaches them:
   * making them all first kept a film of 150 shots closed for 15 seconds.
   */
  const playable = (asset: MediaAsset, used: ReadonlySet<AssetId>) => {
    const { id, width, height } = asset;
    const shown: Array<Omit<ResolvedMedia, "path"> & { src: string }> = [];
    let missing = false;
    if (asset.kind !== "video" && used.has(id)) {
      missing = needsDownload(asset);
      const src = missing ? urlPlaceholder : still(asset);
      shown.push({ assetId: id, hasAudio: false, height, src, width });
    }
    const playback = asset.kind === "video" ? id : movingId(id);
    if (!used.has(playback)) {
      return { id, missing, shown };
    }
    const cached = prepared.get(playback);
    if (cached) {
      const { path, ...rest } = cached;
      shown.push({ ...rest, src: url(path, id) });
      return { id, missing, shown };
    }
    if (asset.source._tag === "Photos" && asset.availability === "cloudOnly") {
      const src = needsDownload(asset) ? urlPlaceholder : still(asset);
      shown.push({ assetId: playback, hasAudio: false, height, src, width });
      return { id, missing: true, shown };
    }
    shown.push({
      assetId: playback,
      durationMs: asset.durationMs ?? movingLengths.get(playback) ?? LIVE_PHOTO_MS,
      // Nobody knows yet, and silence plays as silence.
      hasAudio: true,
      height,
      src:
        asset.source._tag === "Disk"
          ? url(asset.source.path, id)
          : lazyUrl(
              "video:" + playback,
              copyOne(
                asset,
                join(scratch, randomUUID()),
                asset.kind === "livePhoto" ? "video" : undefined,
              ).pipe(Effect.map(({ media }) => media.path)),
              id,
            ),
      width,
    });
    return { id, missing, shown };
  };
  let offered: { cut: Cut["id"]; project: Project["id"]; ids: ReadonlySet<AssetId> } | undefined;
  const preview = Effect.fnUntraced(function* (film: Film, lost: ReadonlyArray<LostFootage>) {
    const cut = fitMoving(
      prepareCut(film.cut).cut,
      movingLengths,
      film.project.frameRate,
      SLOWEST_SHOWN,
    );
    const { height, width } = film.project;
    const generated = yield* findGenerated(film.directory, [
      ...generatedClips(cut),
      ...(cut.voiceScript ?? []).flatMap((line) => line.recording ?? []),
    ]);
    const used = new Set(cut.video.map((clip) => clip.assetId));
    const unknown = film.assets.filter(needsDownload);
    if (unknown.length > 0) {
      const found = yield* library.withPicture(unknown).pipe(
        Effect.catch((error) => {
          recordError("preview", error);
          return Effect.succeed(new Set<AssetId>());
        }),
      );
      found.forEach((id) => pictured.add(id));
    }
    const items = film.assets.map((asset) => playable(asset, used));
    const shown = [
      ...items.flatMap((item) => item.shown),
      ...lost
        .flatMap(({ assetId }) => [assetId, movingId(assetId)])
        .map((assetId) => ({ assetId, hasAudio: false, height, src: urlLost, width })),
    ];
    const missingAssetIds = items.filter((item) => item.missing).map((item) => item.id);
    offered = { cut: film.cut.id, project: film.project.id, ids: new Set(missingAssetIds) };
    return {
      ...format(film.project),
      missingAssetIds,
      lost,
      cut: publicCut(cut),
      media: shown.map(({ src: _src, ...item }) => ({ ...item, path: item.assetId })),
      mediaUrls: {
        lost: urlLost,
        assets: Object.fromEntries(shown.map((item) => [item.assetId, item.src])),
        generated: Object.fromEntries(
          [...generated].map(([key, path]) => [opaque(key), url(path)]),
        ),
      },
    };
  });
  const soundLevels = Effect.fnUntraced(function* ({
    cut,
    directory,
  }: Pick<Film, "cut" | "directory">) {
    const sounds = yield* findGenerated(directory, [...cut.music, ...cut.voice]);
    const provider = yield* AudioProvider;
    const found = yield* Effect.forEach(
      sounds,
      ([key, file]) =>
        Effect.gen(function* () {
          const name = basename(file) + ".levels.json";
          // A sound never changes under its name, so its levels are kept beside it.
          const saved = yield* read(join(dirname(file), name), Levels);
          const levels = saved ?? (yield* provider.readLevels(file));
          if (!saved) {
            yield* save(dirname(file), name, levels);
          }
          return [[opaque(key), levels] as const];
        }).pipe(Effect.orElseSucceed(() => [])),
      { concurrency: 4 },
    );
    return Object.fromEntries(found.flat());
  });
  /**
   * A video that wasn't copied to its end still opens at its full length. Rendered, its picture
   * would stand still from where the file breaks off, and nobody would say why.
   */
  const checkFootage = Effect.fnUntraced(function* (
    cut: Cut,
    media: ReadonlyArray<ResolvedMedia>,
    frameRate: Project["frameRate"],
    names: ReadonlyMap<AssetId, string>,
  ) {
    const ends = new Map<AssetId, number>();
    const durations = new Map(media.map((item) => [item.assetId, item.durationMs]));
    const shots = cut.video.toSorted((a, b) => a.startFrame - b.startFrame);
    for (const [index, clip] of shots.entries()) {
      const duration = durations.get(clip.assetId);
      if (duration === undefined) {
        continue;
      }
      const { stop, problems } = sourceRange(clip, shots[index + 1], frameRate, duration);
      if (problems.some((problem) => problem._tag === "MissingHandle")) {
        return yield* Effect.fail("MissingHandle" as const);
      }
      if (problems.length) {
        return yield* Effect.fail(
          unreadable([names.get(clip.assetId) ?? ""], "The video ends before the shot"),
        );
      }
      ends.set(clip.assetId, Math.max(ends.get(clip.assetId) ?? 0, stop));
    }
    const broken = yield* Effect.filter(
      media,
      ({ assetId, durationMs, path }) => {
        return durationMs === undefined
          ? Effect.succeed(false)
          : library.isCutShort(path, Math.min(durationMs, ends.get(assetId) ?? 0));
      },
      { concurrency: 4 },
    );
    if (broken.length > 0) {
      const files = new Set(broken.map(({ assetId }) => names.get(assetId) ?? ""));
      return yield* Effect.fail(unreadable([...files], "The video breaks off"));
    }
  });
  const run = Effect.fnUntraced(function* (
    film: Film,
    folder: string,
    { formats, resolution, codec }: ExportOptions,
    report: Report,
    publish: Publish,
    downloads?: ReadonlySet<AssetId>,
  ) {
    const project = { ...film.project, ...exportSize(film.project, resolution) };
    const destination = yield* exportFolder.open(folder, safeName(project.name));
    const taken = yield* io(() => readdir(destination));
    const finalFolder = join(
      destination,
      exportFolderName(film.project.name, film.cut.version, taken),
    );
    const output = yield* unfinishedExport(home, destination);
    report("copying", 0, film.assets.length);
    const { cut: planned } = prepareCut(film.cut);
    const media = yield* copy(
      { ...film, cut: planned },
      join(output, "Media"),
      "copying",
      report,
      downloads,
    );
    const cut = fitMoving(planned, movingLengths, project.frameRate, SLOWEST_MADE);
    const names = new Map(
      film.assets.flatMap(({ id, filename }) => [
        [id, filename],
        [movingId(id), filename],
      ]),
    );
    yield* checkFootage(cut, media, project.frameRate, names);
    const generated = yield* findGenerated(film.directory, generatedClips(cut));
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
            Effect.mapError((error) => {
              const name = "assetId" in error && names.get(AssetId.make(error.assetId ?? ""));
              return name ? unreadable([name], "Rendering stopped") : ("RenderFailed" as const);
            }),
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
    publish({
      _tag: "Exported",
      folderId,
      folderPath: shownPath(finalFolder),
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
    const { cut } = prepareCut(film.cut);
    // One file that can't be used must not keep the others from the film.
    const bad: Array<ReturnType<typeof unreadable>> = [];
    for (const [index, asset] of assets.entries()) {
      const media = yield* copy(
        { cut, assets: [asset] },
        scratch,
        "downloading",
        (stage, done) => report(stage, index + done, assets.length),
        offer.ids,
      ).pipe(
        Effect.catchTag("MediaUnreadable", (error) => {
          bad.push(error);
          return Effect.succeed([]);
        }),
      );
      media.forEach((item) => prepared.set(item.assetId, item));
    }
    if (bad.length > 0) {
      const files = bad.flatMap(({ filenames }) => filenames);
      const details = bad.map(({ message }) => message).join("\n");
      return yield* Effect.fail(unreadable(files, details));
    }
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
  const libraryVideo = (asset: MediaAsset) => {
    const playback = asset.kind === "livePhoto" ? movingId(asset.id) : asset.id;
    const result = playable(asset, new Set([playback]));
    return result.missing ? undefined : result.shown[0]?.src;
  };
  return { libraryVideo, folders, preview, soundLevels, run, prepare, recording };
}
