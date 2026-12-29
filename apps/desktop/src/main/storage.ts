import { database } from "./library-db";
import type { LibraryDatabase } from "./library-db";
import { assetIdOf } from "@magpiecut/photos";
import { createHash, randomUUID } from "node:crypto";
import { stat, mkdir, readFile, readdir, rename, writeFile, rm } from "node:fs/promises";

import { join } from "node:path";
import {
  ModelCheck,
  ModelName,
  ModelServer,
  validHistory,
  Tool,
  ToolChoice,
  MediaAsset,
  AssetDescription,
  AssetId,
  Project,
} from "@magpiecut/core";
import type { ProjectId, Cut, LibraryQuery } from "@magpiecut/core";
import { Effect, Schema as S } from "effect";

export const io = <A>(run: () => Promise<A>) =>
  Effect.tryPromise({ try: run, catch: () => "StorageFailed" as const });
export const opaque = (value: string) =>
  AssetId.make(createHash("sha256").update(value).digest("hex"));
// Keep the facts from the picker so reopening a film only needs stat, never ffprobe.
const Disk = S.Struct({ asset: MediaAsset, stamp: S.String });
const Source = S.Union([AssetId, Disk]);
type Source = typeof Source.Type;
const fileId = (id: AssetId, stamp: string) => opaque(JSON.stringify([id, stamp]));
const sourceId = (source: Source) =>
  typeof source === "string" ? opaque(source) : fileId(source.asset.id, source.stamp);
const File = S.Struct({ version: S.Literal(1), project: Project, sources: S.Array(Source) });
const versions = S.Struct({
  version: S.optionalKey(S.Number),
  project: S.optionalKey(S.Struct({ schemaVersion: S.optionalKey(S.Number) })),
});
async function fingerprint(path: string) {
  const info = await stat(path, { bigint: true });
  if (!info.isFile()) {
    throw new Error("Missing file");
  }
  // The same file keeps these on a new Mac or after a restore. Whole seconds, because some disks
  // round the time.
  return [info.size, info.mtimeNs / 1_000_000_000n].join(":");
}
const stampOf = (path: string) =>
  Effect.tryPromise({ try: () => fingerprint(path), catch: () => "MediaGone" as const });
const Description = S.Struct({ version: S.Literal(1), description: AssetDescription });
export const read = <A, I>(file: string, schema: S.Codec<A, I>) =>
  Effect.gen(function* () {
    const data = yield* io(() =>
      readFile(file, "utf8").catch((error: unknown) => {
        if (error instanceof Error && "code" in error && error.code === "ENOENT") {
          return undefined;
        }
        throw error;
      }),
    );
    if (data === undefined) {
      return undefined;
    }
    const raw = yield* S.decodeUnknownEffect(S.fromJsonString(S.Unknown))(data).pipe(
      Effect.mapError(() => "DamagedFile" as const),
    );
    return yield* S.decodeUnknownEffect(schema, { onExcessProperty: "error" })(raw).pipe(
      Effect.mapError(() => {
        const version = S.decodeUnknownOption(versions)(raw);
        if (
          version._tag === "Some" &&
          ((version.value.version ?? 1) > 1 || (version.value.project?.schemaVersion ?? 1) > 1)
        ) {
          return "NewerFile" as const;
        }
        // A permissive decode succeeding means a newer writer added fields.
        return S.is(schema)(raw) ? ("NewerFile" as const) : ("DamagedFile" as const);
      }),
    );
  });

export const save = (directory: string, name: string, value: unknown) =>
  Effect.uninterruptible(
    io(async () => {
      await mkdir(directory, { recursive: true });
      const tmp = join(directory, randomUUID() + ".tmp");
      try {
        await writeFile(tmp, JSON.stringify(value), { flag: "wx", flush: true, mode: 0o600 });
        await rename(tmp, join(directory, name));
      } finally {
        await rm(tmp, { force: true });
      }
    }),
  );

const mask = <A extends { readonly path: string }>(clip: A) => ({
  ...clip,
  path: opaque(clip.path),
});
export const publicCut = (cut: Cut): Cut => {
  return {
    ...cut,
    ...(cut.voiceScript && {
      voiceScript: cut.voiceScript.map((line) =>
        line.recording ? { ...line, recording: mask(line.recording) } : line,
      ),
    }),
    graphics: cut.graphics.map(mask),
    music: cut.music.map(mask),
    voice: cut.voice.map(mask),
  };
};
export const publicProject = (project: Project) => ({
  ...project,
  cuts: project.cuts.map(publicCut),
});
export const usedIds = (cut: Cut) => [...new Set(cut.video.map((clip) => clip.assetId))];
export const projectReferences = (project: Project) => [
  ...new Set([...project.assetIds, ...project.cuts.flatMap(usedIds)]),
];

const Consent = S.Struct({
  role: S.Literals(["describe", "plan", "pictures", "chat", "models", "libraryChat"]),
  tool: Tool,
  destination: S.optionalKey(S.String),
});
export type Consent = typeof Consent.Type;
const PickedModel = S.Struct({ tool: Tool, model: ModelName });
const Preferences = S.Struct({
  describeModel: S.optionalKey(PickedModel),
  planModel: S.optionalKey(PickedModel),
  own: S.optionalKey(
    S.Struct({
      server: ModelServer,
      keyId: S.optionalKey(S.String.check(S.isUUID())),
      models: S.Array(ModelName),
      checked: S.Array(ModelCheck),
    }),
  ),
  consents: S.optionalKey(S.Array(Consent)),
  describe: S.optionalKey(ToolChoice),
  plan: S.optionalKey(ToolChoice),
  pictures: S.optionalKey(ToolChoice),
  speech: S.optionalKey(ToolChoice),
  music: S.optionalKey(ToolChoice),
  effects: S.optionalKey(ToolChoice),
  video: S.optionalKey(ToolChoice),
});
export type Preferences = typeof Preferences.Type;
// Keep the original documents as a recovery copy. The marker is written last and each
// committed batch is insert-only, so a crash can neither lose a note nor roll a newer one back.
export const migrateDescriptions = Effect.fnUntraced(function* (root: string, db: LibraryDatabase) {
  if (yield* database(db.migrated)) {
    return;
  }
  const dir = join(root, "descriptions");
  const names = yield* io(async () => {
    await mkdir(dir, { recursive: true });
    return (await readdir(dir)).filter((name) => /^[a-f0-9]{64}\.json$/u.test(name)).sort();
  });
  const decode = S.decodeUnknownEffect(S.fromJsonString(S.Unknown));
  for (let start = 0; start < names.length; start += 64) {
    const notes = yield* Effect.forEach(
      names.slice(start, start + 64),
      Effect.fnUntraced(function* (name) {
        const path = join(dir, name);
        const data = yield* io(() => readFile(path, "utf8"));
        const file = yield* decode(data).pipe(Effect.orElseSucceed(() => undefined));
        if (S.is(Description)(file) && opaque(file.description.assetId) + ".json" === name) {
          return [file.description];
        }
        // Leave documents from a newer version alone, just as we do for project files.
        const version = yield* S.decodeUnknownEffect(S.fromJsonString(versions))(data).pipe(
          Effect.orElseSucceed(() => undefined),
        );
        if ((version?.version ?? 1) <= 1) {
          yield* io(() => rename(path, path + "." + randomUUID() + ".damaged"));
        }
        return [];
      }),
      { concurrency: 16 },
    );
    yield* database(() => db.importNotes(notes.flat()));
  }
  yield* database(db.finishMigration);
});

export function storage(root: string, db: LibraryDatabase) {
  const sources = new Map<AssetId, Source>();
  const assets = new Map<AssetId, MediaAsset>();
  const remember = (source: Source) => {
    const id = sourceId(source);
    sources.set(id, source);
    if (typeof source !== "string") {
      assets.set(id, { ...source.asset, id });
    }
    return id;
  };
  const register = (asset: MediaAsset) => {
    const id = remember(asset.id);
    const item = { ...asset, id };
    assets.set(id, item);
    return item;
  };
  const registerDisk = (asset: MediaAsset, stamp: string) => ({
    ...asset,
    id: remember({ asset, stamp }),
  });
  const restore = (id: AssetId) => {
    const saved = db.stored(id);
    if (!saved) {
      return;
    }
    const { asset, stamp } = saved;
    const originalAsset = { ...asset, id: assetIdOf(asset.source) };
    if (asset.source._tag === "Disk" && stamp !== null) {
      registerDisk(originalAsset, stamp);
    } else if (asset.source._tag === "Photos") {
      register(originalAsset);
    }
  };
  const lookup = (id: AssetId) => {
    if (!sources.has(id)) {
      restore(id);
    }
    return sources.get(id);
  };
  const registerFiles = Effect.fnUntraced(function* (files: ReadonlyArray<MediaAsset>) {
    const paths = new Set(files.map((item) => item.id));
    const picked = yield* Effect.forEach(
      files,
      Effect.fnUntraced(function* (asset) {
        if (asset.source._tag !== "Disk") {
          return yield* Effect.fail("InvalidRequest" as const);
        }
        const stamp = yield* stampOf(asset.source.path);
        return registerDisk(asset, stamp);
      }),
      { concurrency: 16 },
    );
    const ids = new Set(picked.map((item) => item.id));
    const replaced = [...sources].flatMap(([id, source]) =>
      !ids.has(id) && paths.has(typeof source === "string" ? source : source.asset.id) ? [id] : [],
    );
    return { picked, replaced };
  });
  const checkFile = Effect.fnUntraced(function* (id: AssetId) {
    const source = lookup(id);
    if (typeof source === "string" && source.startsWith("disk:")) {
      return yield* Effect.fail("MediaChanged" as const);
    }
    if (source && typeof source !== "string" && source.asset.source._tag === "Disk") {
      const stamp = yield* stampOf(source.asset.source.path);
      if (stamp !== source.stamp) {
        return yield* Effect.fail("MediaChanged" as const);
      }
    }
  });
  const isDisk = (id: AssetId) => {
    const source = lookup(id);
    return typeof source === "string" ? source.startsWith("disk:") : source !== undefined;
  };
  const checkFiles = (ids: ReadonlyArray<AssetId>) =>
    Effect.forEach(ids.filter(isDisk), checkFile, { concurrency: 16, discard: true });
  const intact = (ids: ReadonlyArray<AssetId>) =>
    Effect.filter(ids, (id) => checkFile(id).pipe(Effect.isSuccess), { concurrency: 16 });
  const original = (id: AssetId) =>
    Effect.fromNullishOr(lookup(id)).pipe(Effect.mapError(() => "MediaGone" as const));
  const directory = (id: ProjectId) => join(root, "projects", opaque(id));
  const load = Effect.fnUntraced(function* (dir: string) {
    const file = yield* read(join(dir, "project.json"), File);
    if (!file) {
      return yield* Effect.fail("ProjectMissing" as const);
    }
    const known = new Set(file.sources.map(sourceId));
    if (
      directory(file.project.id) !== dir ||
      !validHistory(file.project.cuts) ||
      file.sources.some(
        (source) =>
          typeof source !== "string" &&
          (source.asset.source._tag !== "Disk" ||
            source.asset.id !== "disk:" + source.asset.source.path),
      ) ||
      projectReferences(file.project).some((id) => !known.has(id))
    ) {
      return yield* Effect.fail("DamagedFile" as const);
    }
    file.sources.forEach(remember);
    if (file.project.changedAt) {
      return file.project;
    }
    const info = yield* io(() => stat(join(dir, "project.json")));
    return { ...file.project, changedAt: info.mtime.toISOString() };
  });
  const listProjects = Effect.gen(function* () {
    const folder = join(root, "projects");
    const names = yield* io(async () => {
      await mkdir(folder, { recursive: true });
      return readdir(folder, { withFileTypes: true });
    });
    const projects: Array<Project> = [];
    let damagedCount = 0;
    let newerCount = 0;
    for (const entry of names) {
      if (!entry.isDirectory() || !/^[a-f0-9]{64}$/u.test(entry.name)) {
        continue;
      }
      const project = yield* load(join(folder, entry.name)).pipe(
        Effect.catch((error) =>
          error === "StorageFailed" ? Effect.fail(error) : Effect.succeed(error),
        ),
      );
      if (project === "NewerFile") {
        newerCount++;
      } else if (typeof project !== "string") {
        projects.push(publicProject(project));
      } else {
        damagedCount++;
      }
    }
    projects.sort((a, b) => (b.changedAt ?? "").localeCompare(a.changedAt ?? ""));
    return { projects, damagedCount, newerCount };
  });
  const write = Effect.fnUntraced(function* (input: Project) {
    const project = { ...input, changedAt: new Date().toISOString() };
    const refs = yield* Effect.forEach(projectReferences(project), original);
    yield* save(
      directory(project.id),
      "project.json",
      File.make({ version: 1, project, sources: refs }),
    );
    return publicProject(project);
  });
  const descriptions = Effect.fnUntraced(function* (ids: ReadonlyArray<AssetId>) {
    const notes = new Map<AssetId, AssetDescription>();
    // Only check the files that actually have notes. Large pickers often have none.
    for (const id of new Set(ids)) {
      const note = yield* database(() => db.description(id));
      if (note) {
        notes.set(id, note);
      }
    }
    const found = yield* intact([...notes.keys()]);
    const result = new Map<AssetId, AssetDescription>();
    for (const id of found) {
      yield* original(id);
      const note = notes.get(id);
      if (note) {
        result.set(id, note);
      }
    }
    return result;
  });
  return {
    preferences: read(join(root, "tools.json"), Preferences).pipe(
      Effect.map((value) => value ?? Preferences.make({})),
      // Losing a choice of tools is better than losing every tool.
      Effect.catch((error) =>
        error === "StorageFailed" ? Effect.fail(error) : Effect.succeed(Preferences.make({})),
      ),
    ),
    savePreferences: (value: Preferences) => save(root, "tools.json", value),
    directory,
    assets,
    original,
    register,
    registerFiles,
    registerDisk,
    // A scan can see tens of thousands of items. Let lookup restore them from SQLite on demand.
    // Refresh metadata already used by the window, including any Photos album covers.
    forIndex: (asset: MediaAsset, stamp: string | null) => {
      const id = stamp === null ? opaque(asset.id) : fileId(asset.id, stamp);
      const item = { ...asset, id };
      if (sources.has(id)) {
        assets.set(id, item);
      }
      return item;
    },
    knownFile: (path: string, stamp: string) => {
      const id = fileId(assetIdOf({ _tag: "Disk", path }), stamp);
      return assets.get(id) ?? db.stored(id)?.asset;
    },
    db,
    search: (scope: Pick<Project, "sourceId" | "assetIds">, query: LibraryQuery) =>
      database(() => db.searchFilm(scope, query)),
    read: (ids: ReadonlyArray<AssetId>, sourceId: string | null = null) =>
      database(() => db.read(ids, sourceId).map(({ description }) => description)),
    isDisk,
    checkFiles,
    checkFile,
    intact,
    remember,
    listProjects,
    write,
    descriptions,
    get: (id: ProjectId) => load(directory(id)),
    saveDescription: (description: AssetDescription) =>
      database(() => {
        const source = sources.get(description.assetId);
        db.save(
          description,
          assets.get(description.assetId),
          typeof source === "object" ? source.stamp : null,
        );
      }),
  };
}
export type Store = ReturnType<typeof storage>;
