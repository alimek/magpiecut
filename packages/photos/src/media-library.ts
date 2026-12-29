import { watch, constants } from "node:fs";
import { copyFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { AlbumId } from "@magpiecut/core";
import type { Album, AssetId, MediaAsset, PhotosAccess, ResolvedMedia } from "@magpiecut/core";
import { Context, Effect, FileSystem, Layer, Semaphore, Stream } from "effect";
import { ChildProcessSpawner } from "effect/process";
import type { PlatformError } from "effect/PlatformError";
import { assetIdOf, lookupOf } from "./asset-id.ts";
import { copyName } from "./copy-name.ts";
import { diskFileToAsset, macVideoFacts, pictureFacts, toResolvedMedia } from "./disk-file.ts";
import type { FileFacts } from "./disk-file.ts";
import { HelperFailed, MediaGone, MediaUnreadable, WriteFailed } from "./errors.ts";
import type { MediaLibraryError } from "./errors.ts";
import type { HelperMessage, PhotoContext, PhotosItem } from "./helper-messages.ts";
import { partsOf, photosItemToAsset } from "./photos-item.ts";
import { makeCutShortCheck, makePhotosHelper, makeVideoProbe } from "./programs.ts";

export type MediaLibraryConfig = {
  /** Absolute path of ffprobe. */
  readonly ffprobePath: string;
  /** Absolute path of `magpie-photos`. */
  readonly helperPath: string;
};

export type PreviewOptions = {
  /**
   * Lets Photos download from iCloud to get the full quality. Without it, the preview is the best
   * one on this Mac, which can be smaller than asked.
   */
  readonly allowDownload?: boolean;
  /** Length of the longer side. A smaller original is not enlarged. */
  readonly maxPixels: number;
};

/** A JPEG we wrote. */
export type PreviewImage = {
  readonly height: number;
  readonly path: string;
  readonly width: number;
};
export type FrameImage = PreviewImage & {
  readonly atMs: number;
  /** Of the whole video. */
  readonly framesPerSecond?: number;
};

export type CopyEvent =
  | { readonly _tag: "Progress"; readonly fraction: number }
  | {
      readonly _tag: "Copied";
      /** The requested part, or the picture when copying both parts of a Live Photo. */
      readonly media: ResolvedMedia;
      /** The moving part of a Live Photo. */
      readonly pairedVideo?: ResolvedMedia;
    };

export type DiskFiles = {
  readonly assets: ReadonlyArray<MediaAsset>;
  /** Files that are gone or are neither a picture nor a video we can read. */
  readonly unusablePaths: ReadonlyArray<string>;
};

/**
 * The user's footage, from Apple Photos and from disk. Every item is a `MediaAsset`, and the
 * methods that take one work the same wherever it lives. Nothing here changes the user's library
 * or files.
 *
 * Interrupting any of these stops the program doing the work and removes unfinished copies.
 */
export class MediaLibrary extends Context.Service<
  MediaLibrary,
  {
    /** Whether we may read Photos. Never shows a prompt. */
    readonly photosAccess: Effect.Effect<PhotosAccess, MediaLibraryError>;

    /** Shows the system's permission prompt if the user has not answered it before. */
    readonly requestPhotosAccess: Effect.Effect<PhotosAccess, MediaLibraryError>;

    /** Only an explicit library scan may read captions and user album names. */
    readonly scanPhotos: (
      album?: AlbumId,
    ) => Effect.Effect<
      ReadonlyArray<{ asset: MediaAsset; context: PhotoContext | undefined }>,
      MediaLibraryError
    >;
    readonly placeName: (
      latitude: number,
      longitude: number,
      language: "en" | "pl",
    ) => Effect.Effect<{ name: string; timeZone?: string } | undefined, MediaLibraryError>;
    readonly listFiles: (
      path: string,
      folder: boolean,
    ) => Effect.Effect<ReadonlyArray<{ path: string; stamp: string }>, MediaLibraryError>;
    /** Each notification asks for a fresh listing. Interruption releases the watcher. */
    readonly watchPhotos: (changed: () => void) => Effect.Effect<void, MediaLibraryError>;
    readonly watchDisk: (
      path: string,
      folder: boolean,
      changed: () => void,
    ) => Effect.Effect<void, MediaLibraryError>;

    /** The whole library, Favourites and the user's albums, without the empty ones. */
    readonly listAlbums: Effect.Effect<ReadonlyArray<Album>, MediaLibraryError>;

    /** Everything in an album, in its own order. Never downloads from iCloud. */
    readonly listAssets: (
      albumId: AlbumId,
    ) => Effect.Effect<ReadonlyArray<MediaAsset>, MediaLibraryError>;

    /**
     * Finds items again by the IDs from an earlier launch, also after the user moved to another Mac.
     * Each comes back under the ID it was asked for. Items that are gone are left out.
     */
    readonly getAssets: (
      ids: ReadonlyArray<AssetId>,
    ) => Effect.Effect<ReadonlyArray<MediaAsset>, MediaLibraryError>;

    /** Turns files the user picked into assets. */
    readonly openFiles: (
      paths: ReadonlyArray<string>,
    ) => Effect.Effect<DiskFiles, MediaLibraryError>;

    /**
     * Which of these items `writePreview` can show without a download. Only asking Photos tells
     * this about an item in iCloud. Files on disk are always here.
     */
    readonly withPicture: (
      assets: ReadonlyArray<MediaAsset>,
    ) => Effect.Effect<ReadonlySet<AssetId>, MediaLibraryError>;

    /** Writes a JPEG of a photo, or of the start of a video, to `file`. */
    readonly writePreview: (
      asset: MediaAsset,
      file: string,
      options: PreviewOptions,
    ) => Effect.Effect<PreviewImage, MediaLibraryError>;

    /**
     * Writes one JPEG per position in a video to `folder`, in the order asked. A position past the
     * end gives the last frame. A video that is only in iCloud fails with `NotOnThisMac` unless a
     * download is allowed, and that downloads the whole video.
     */
    readonly writeFrames: (
      asset: MediaAsset,
      atMs: ReadonlyArray<number>,
      folder: string,
      options: PreviewOptions,
    ) => Effect.Effect<ReadonlyArray<FrameImage>, MediaLibraryError>;

    /** A short section with labels relative to its start. The caller owns the temporary folder. */
    readonly sampleVideo: (
      asset: MediaAsset,
      part: { startMs: number; lengthMs: number; intervalMs: number },
      folder: string,
      options: PreviewOptions,
    ) => Effect.Effect<
      {
        readonly frames: ReadonlyArray<{ path: string; timesMs: ReadonlyArray<number> }>;
        readonly changesMs: ReadonlyArray<number>;
        readonly framesPerSecond?: number;
        readonly sound?: string;
        readonly audioLeadMs: number;
      },
      MediaLibraryError
    >;

    /**
     * Whether a video file breaks off before this position, for example because copying it was
     * stopped. Such a file still opens and gives its full length.
     */
    readonly isCutShort: (
      path: string,
      untilMs: number,
    ) => Effect.Effect<boolean, MediaLibraryError>;

    /**
     * Copies an item in full quality to `folder`, downloading only with permission. An item
     * edited in Photos is copied as edited. Ends with one `Copied`. The files appear in the folder
     * only when they are complete, and replace an earlier copy of the same item.
     */
    readonly copyOriginal: (
      asset: MediaAsset,
      folder: string,
      livePart?: "photo" | "video",
      allowDownload?: boolean,
    ) => Stream.Stream<CopyEvent, MediaLibraryError>;
  }
>()("@magpiecut/photos/MediaLibrary") {
  static readonly layer = (config: MediaLibraryConfig): Layer.Layer<MediaLibrary> =>
    Layer.effect(MediaLibrary, make(config)).pipe(Layer.provide(nodeServices));
}

/** Previews are asked for by the screenful. More processes than this only slow each other down. */
const previewsAtOnce = 4;
/** Waiting for iCloud takes no work here, and must not hold up the pictures on the screen. */
const downloadsAtOnce = 12;
const probesAtOnce = 8;
/** Keeps a command line far below the limit of macOS, about 1 MB. */
const argumentsAtOnce = 500;
const copyChunkBytes = 4 * 1024 * 1024;

const option = (name: string, values: ReadonlyArray<string>) =>
  values.flatMap((value) => [`--${name}`, value]);

const inBatches = <Item>(items: ReadonlyArray<Item>): ReadonlyArray<ReadonlyArray<Item>> =>
  Array.from({ length: Math.ceil(items.length / argumentsAtOnce) }, (_, index) =>
    items.slice(index * argumentsAtOnce, (index + 1) * argumentsAtOnce),
  );

const sourceArguments = ({ source }: MediaAsset): ReadonlyArray<string> =>
  source._tag === "Disk"
    ? option("path", [source.path])
    : [
        ...option("local", [source.localIdentifier]),
        ...option("cloud", source.cloudIdentifier === undefined ? [] : [source.cloudIdentifier]),
      ];

const previewArguments = ({ allowDownload = false, maxPixels }: PreviewOptions) => [
  ...option("max-pixels", [String(maxPixels)]),
  ...option("download", [allowDownload ? "yes" : "no"]),
];

const writeFailed = (error: PlatformError) => new WriteFailed({ message: error.message });

const make = Effect.fnUntraced(function* (config: MediaLibraryConfig) {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const fs = yield* FileSystem.FileSystem;
  const previewSlots = yield* Semaphore.make(previewsAtOnce);
  const downloadSlots = yield* Semaphore.make(downloadsAtOnce);
  const slots = ({ allowDownload }: PreviewOptions) =>
    allowDownload ? downloadSlots : previewSlots;
  const runHelper = makePhotosHelper(spawner, config.helperPath);
  const probeVideo = makeVideoProbe(spawner, config.ffprobePath);

  /** Runs the helper to the end and keeps its answers of one type. */
  const ask = <Type extends HelperMessage["type"]>(type: Type, args: ReadonlyArray<string>) =>
    runHelper(args).pipe(
      Stream.runCollect,
      Effect.map((messages) =>
        messages.filter(
          (message): message is Extract<HelperMessage, { type: Type }> => message.type === type,
        ),
      ),
    );

  const askAccess = (name: "access" | "request-access") =>
    ask("access", [name]).pipe(
      Effect.flatMap(([answer]) =>
        answer === undefined
          ? Effect.fail(new HelperFailed({ message: "magpie-photos did not report access" }))
          : Effect.succeed(answer.access),
      ),
    );

  const createFolder = (folder: string) =>
    fs.makeDirectory(folder, { recursive: true }).pipe(Effect.mapError(writeFailed));

  const inspectFiles = Effect.fnUntraced(function* (paths: ReadonlyArray<string>) {
    const facts = new Map<string, FileFacts>();
    const problems = new Map<string, string>();
    for (const batch of inBatches(paths)) {
      for (const picture of yield* ask("picture", ["inspect", ...option("path", batch)])) {
        facts.set(picture.path, pictureFacts(picture));
      }
    }
    const others = paths.filter((path) => !facts.has(path));
    const videos = yield* Effect.forEach(others, probeVideo, { concurrency: probesAtOnce });
    for (const [index, path] of others.entries()) {
      const video = videos[index];
      if (video?.facts) {
        facts.set(path, video.facts);
      } else {
        problems.set(path, `ffprobe: ${video?.problem ?? ""}`);
      }
    }
    // macOS plays its own recordings even when ffprobe can't make sense of them.
    for (const batch of inBatches([...problems.keys()])) {
      yield* runHelper(["inspect-videos", ...option("path", batch)]).pipe(
        Stream.runForEach((message) =>
          Effect.sync(() => {
            if (message.type === "video") {
              facts.set(message.path, macVideoFacts(message));
            } else if (message.type === "notVideo") {
              problems.set(
                message.path,
                `${problems.get(message.path) ?? ""}\nmacOS: ${message.reason}`,
              );
            }
          }),
        ),
      );
    }
    return { facts, problems };
  });

  const openFiles = Effect.fn("MediaLibrary.openFiles")(function* (paths: ReadonlyArray<string>) {
    const absolute = [...new Set(paths.map((path) => resolve(path)))];
    const { facts } = yield* inspectFiles(absolute);
    return {
      assets: absolute.flatMap((path) => {
        const file = facts.get(path);
        return file === undefined ? [] : [diskFileToAsset(path, file)];
      }),
      unusablePaths: absolute.filter((path) => !facts.has(path)),
    };
  });

  const getAssets = Effect.fn("MediaLibrary.getAssets")(function* (ids: ReadonlyArray<AssetId>) {
    const found = new Map<string, MediaAsset>();
    const wanted = ids.flatMap((id) => {
      const lookup = lookupOf(id);
      return lookup === undefined ? [] : [{ id, ...lookup }];
    });

    const inPhotos = wanted.filter(({ place }) => place !== "disk");
    for (const batch of inBatches(inPhotos)) {
      const args = batch.flatMap(({ identifier, place }) => option(place, [identifier]));
      for (const item of yield* ask("asset", ["assets", ...args])) {
        for (const identifier of item.requestedAs) {
          found.set(identifier, photosItemToAsset(item));
        }
      }
    }

    const onDisk = wanted.filter(({ place }) => place === "disk");
    for (const asset of (yield* openFiles(onDisk.map(({ identifier }) => identifier))).assets) {
      if (asset.source._tag === "Disk") {
        found.set(asset.source.path, asset);
      }
    }

    // Turning on iCloud Photos can give an item a new ID. Its description is stored under the old
    // one, so that is the one to answer with.
    return wanted.flatMap(({ id, identifier }) => {
      const asset = found.get(identifier);
      return asset === undefined ? [] : [{ ...asset, id }];
    });
  });

  const withPicture = Effect.fn("MediaLibrary.withPicture")(function* (
    assets: ReadonlyArray<MediaAsset>,
  ) {
    const found = new Set<string>();
    const inPhotos = assets.flatMap(({ source }) =>
      source._tag === "Photos" ? [source.localIdentifier] : [],
    );
    for (const batch of inBatches(inPhotos)) {
      for (const item of yield* ask("hasPicture", ["pictures", ...option("local", batch)])) {
        found.add(item.localIdentifier);
      }
    }
    return new Set(
      assets.flatMap(({ id, source }) =>
        source._tag === "Disk" || found.has(source.localIdentifier) ? [id] : [],
      ),
    );
  });

  const writePreview = Effect.fn("MediaLibrary.writePreview")(function* (
    asset: MediaAsset,
    file: string,
    options: PreviewOptions,
  ) {
    const path = resolve(file);
    yield* createFolder(join(path, ".."));
    const [image] = yield* ask("image", [
      "preview",
      ...sourceArguments(asset),
      ...previewArguments(options),
      ...option("output", [path]),
    ]).pipe(Semaphore.withPermit(slots(options)));
    if (image === undefined) {
      return yield* new HelperFailed({ message: "magpie-photos wrote no preview" });
    }
    return { height: image.height, path, width: image.width };
  });

  const writeFrames = Effect.fn("MediaLibrary.writeFrames")(function* (
    asset: MediaAsset,
    atMs: ReadonlyArray<number>,
    folder: string,
    options: PreviewOptions,
  ) {
    const target = resolve(folder);
    yield* createFolder(target);
    const images = yield* ask("image", [
      "frames",
      ...sourceArguments(asset),
      ...previewArguments(options),
      ...option("folder", [target]),
      ...option("at-ms", atMs.map(String)),
    ]).pipe(Semaphore.withPermit(slots(options)));
    return images.map((image, index) => ({
      atMs: image.atMs ?? atMs[index] ?? 0,
      ...(image.framesPerSecond && { framesPerSecond: image.framesPerSecond }),
      height: image.height,
      path: join(target, basename(image.path)),
      width: image.width,
    }));
  });

  /** Moves finished files from the temporary folder to their place and says what they are. */
  const finishCopy = Effect.fnUntraced(function* (
    asset: MediaAsset,
    files: ReadonlyArray<string>,
    folder: string,
  ) {
    const { facts, problems } = yield* inspectFiles(files);
    const copies: Array<{ from: string; media: ResolvedMedia }> = [];
    for (const from of files) {
      const file = facts.get(from);
      if (file === undefined) {
        const { size } = yield* fs.stat(from).pipe(Effect.mapError(writeFailed));
        return yield* new MediaUnreadable({
          message: `${basename(from)} (${size} bytes) cannot be read. ${problems.get(from) ?? ""}`,
        });
      }
      copies.push({ from, media: toResolvedMedia(asset.id, join(folder, basename(from)), file) });
    }
    const [first, second] = copies;
    if (first === undefined) {
      return yield* new MediaGone({ message: `Photos has no file for ${asset.filename}` });
    }
    for (const { from, media } of copies) {
      yield* fs.rename(from, media.path).pipe(Effect.mapError(writeFailed));
    }
    return {
      _tag: "Copied",
      media: first.media,
      ...(second === undefined ? null : { pairedVideo: second.media }),
    } satisfies CopyEvent;
  });

  const copyFromPhotos = Effect.fnUntraced(function* (
    asset: MediaAsset,
    temporary: string,
    folder: string,
    livePart: "photo" | "video" | undefined,
    allowDownload: boolean,
  ) {
    const [item]: ReadonlyArray<PhotosItem> = yield* ask("asset", [
      "assets",
      ...sourceArguments(asset),
    ]);
    if (item === undefined) {
      return yield* new MediaGone({ message: `${asset.filename} is no longer in Photos` });
    }
    const { picture, video } = partsOf(item);
    const selected =
      livePart === "photo" ? [picture] : livePart === "video" ? [video] : [picture, video];
    const parts = selected.filter((part) => part !== undefined);
    if (!parts.length) {
      return yield* new MediaGone({ message: "The requested part is missing" });
    }
    const files = parts.map((part) => join(temporary, copyName(asset, part.filename)));

    const progress = runHelper([
      "copy",
      ...option("download", [allowDownload ? "yes" : "no"]),
      ...option("local", [item.localIdentifier]),
      ...option("folder", [temporary]),
      ...option(
        "role",
        parts.map((part) => part.role),
      ),
    ]).pipe(
      Stream.map((message): CopyEvent => ({
        _tag: "Progress",
        fraction: message.type === "progress" ? message.fraction : 0,
      })),
    );
    // The helper names files after their role. They need their real ending to be recognised.
    const finish = Effect.gen(function* () {
      for (const [index, part] of parts.entries()) {
        yield* fs
          .rename(join(temporary, part.role), files[index] ?? "")
          .pipe(Effect.mapError(writeFailed));
      }
      return yield* finishCopy(asset, files, folder);
    });
    return Stream.concat(progress, Stream.fromEffect(finish));
  });

  const copyFromDisk = Effect.fnUntraced(function* (
    asset: MediaAsset,
    path: string,
    temporary: string,
    folder: string,
  ) {
    const info = yield* fs
      .stat(path)
      .pipe(Effect.mapError(() => new MediaGone({ message: `${asset.filename} is gone` })));
    const target = join(temporary, copyName(asset, basename(path)));
    const finish = Stream.fromEffect(finishCopy(asset, [target], folder));

    // On one disk, macOS shares the data between both files: instant, and without extra space.
    const { dev } = yield* fs.stat(temporary).pipe(Effect.mapError(writeFailed));
    if (dev === info.dev) {
      yield* Effect.tryPromise({
        catch: () => new WriteFailed({ message: `${asset.filename} could not be copied` }),
        try: () => copyFile(path, target, constants.COPYFILE_FICLONE),
      });
      return Stream.concat(Stream.make<[CopyEvent]>({ _tag: "Progress", fraction: 1 }), finish);
    }

    const output = yield* fs.open(target, { flag: "w" }).pipe(Effect.mapError(writeFailed));
    let copiedBytes = 0;
    const progress = fs.stream(path, { chunkSize: copyChunkBytes }).pipe(
      Stream.mapError((error) => new MediaUnreadable({ message: error.message })),
      Stream.mapEffect((chunk) =>
        output.writeAll(chunk).pipe(
          Effect.mapError(writeFailed),
          Effect.map((): CopyEvent => {
            copiedBytes += chunk.length;
            return { _tag: "Progress", fraction: Math.min(1, copiedBytes / Number(info.size)) };
          }),
        ),
      ),
    );
    return Stream.concat(progress, finish);
  });

  const copyOriginal = (
    asset: MediaAsset,
    folder: string,
    livePart?: "photo" | "video",
    allowDownload = false,
  ): Stream.Stream<CopyEvent, MediaLibraryError> =>
    Stream.unwrap(
      Effect.gen(function* () {
        const target = resolve(folder);
        yield* createFolder(target);
        // Inside the target folder, so the last step is a rename and never a second copy.
        const temporary = yield* fs
          .makeTempDirectoryScoped({ directory: target, prefix: ".copying-" })
          .pipe(Effect.mapError(writeFailed));
        return asset.source._tag === "Disk"
          ? yield* copyFromDisk(asset, asset.source.path, temporary, target)
          : yield* copyFromPhotos(asset, temporary, target, livePart, allowDownload);
      }),
    );

  return MediaLibrary.of({
    copyOriginal,
    getAssets,
    isCutShort: makeCutShortCheck(spawner, config.ffprobePath),
    scanPhotos: (album) =>
      ask(
        "asset",
        album === undefined ? ["library"] : ["album", "--id", album, "--context", "yes"],
      ).pipe(
        Effect.map((items) =>
          items.map((item) => ({ asset: photosItemToAsset(item), context: item.context })),
        ),
      ),
    placeName: (latitude, longitude, language) =>
      ask("place", [
        "place",
        "--latitude",
        String(latitude),
        "--longitude",
        String(longitude),
        "--language",
        language,
      ]).pipe(Effect.map(([place]) => place)),
    listFiles: (path, folder) =>
      ask("file", ["files", "--path", path, "--folder", folder ? "yes" : "no"]),
    watchPhotos: (changed) =>
      runHelper(["watch"]).pipe(
        Stream.runForEach((message) =>
          Effect.sync(() => {
            if (message.type === "change") {
              changed();
            }
          }),
        ),
      ),
    watchDisk: (path, folder, changed) =>
      Effect.callback<void, MediaLibraryError>((resume) => {
        const failed = () =>
          resume(Effect.fail(new MediaGone({ message: "The source is unavailable" })));
        try {
          // Watch the parent of a single file so atomic replacements are noticed too.
          const watcher = watch(folder ? path : dirname(path), { recursive: folder }, (_, name) => {
            if (folder || !name || name === basename(path)) {
              changed();
            }
          });
          watcher.on("error", failed);
          return Effect.sync(() => {
            watcher.close();
          });
        } catch {
          failed();
        }
      }),
    listAlbums: ask("album", ["albums"]).pipe(
      Effect.map((albums) =>
        albums.map((album) => ({
          assetCount: album.assetCount,
          ...(album.cover === undefined
            ? null
            : { coverAssetId: assetIdOf({ _tag: "Photos", ...album.cover }) }),
          id: AlbumId.make(album.id),
          title: album.title,
        })),
      ),
      Effect.withSpan("MediaLibrary.listAlbums"),
    ),
    listAssets: Effect.fn("MediaLibrary.listAssets")((albumId: AlbumId) =>
      ask("asset", ["album", ...option("id", [albumId])]).pipe(
        Effect.map((items) => items.map(photosItemToAsset)),
      ),
    ),
    openFiles,
    photosAccess: askAccess("access"),
    requestPhotosAccess: askAccess("request-access"),
    sampleVideo: Effect.fn("MediaLibrary.sampleVideo")(function* (asset, part, folder, options) {
      yield* createFolder(folder);
      const [sample] = yield* ask("sample", [
        "sample",
        ...sourceArguments(asset),
        ...previewArguments(options),
        "--folder",
        folder,
        "--start-ms",
        String(part.startMs),
        "--length-ms",
        String(part.lengthMs),
        "--interval-ms",
        String(part.intervalMs),
      ]).pipe(Semaphore.withPermit(slots(options)));
      if (!sample) {
        return yield* new HelperFailed({ message: "magpie-photos returned no sheets" });
      }
      return {
        frames: sample.sheets.map((timesMs, i) => ({ path: join(folder, `${i}.jpg`), timesMs })),
        changesMs: sample.changes,
        audioLeadMs: sample.audioLeadMs,
        ...(sample.framesPerSecond && { framesPerSecond: sample.framesPerSecond }),
        ...(sample.hasAudio && { sound: join(folder, "sound.caf") }),
      };
    }),
    withPicture,
    writeFrames,
    writePreview,
  });
});
