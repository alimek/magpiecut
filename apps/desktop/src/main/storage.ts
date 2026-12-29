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
import type { ProjectId, Cut } from "@magpiecut/core";
import { Effect, Schema as S } from "effect";

export const io = <A>(run: () => Promise<A>) =>
  Effect.tryPromise({ try: run, catch: () => "StorageFailed" as const });
export const opaque = (value: string) =>
  AssetId.make(createHash("sha256").update(value).digest("hex"));
// Keep the facts from the picker so reopening a film only needs stat, never ffprobe.
const Disk = S.Struct({ asset: MediaAsset, stamp: S.String });
const Source = S.Union([AssetId, Disk]);
type Source = typeof Source.Type;
const sourceId = (source: Source) =>
  opaque(typeof source === "string" ? source : JSON.stringify([source.asset.id, source.stamp]));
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
  role: S.Literals(["describe", "plan", "pictures", "chat", "models"]),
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
export function storage(root: string) {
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
  const registerFiles = Effect.fnUntraced(function* (files: ReadonlyArray<MediaAsset>) {
    const paths = new Set(files.map((item) => item.id));
    const picked = yield* Effect.forEach(
      files,
      Effect.fnUntraced(function* (asset) {
        if (asset.source._tag !== "Disk") {
          return yield* Effect.fail("InvalidRequest" as const);
        }
        const stamp = yield* stampOf(asset.source.path);
        return { ...asset, id: remember({ asset, stamp }) };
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
    const source = sources.get(id);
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
    const source = sources.get(id);
    return typeof source === "string" ? source.startsWith("disk:") : source !== undefined;
  };
  const checkFiles = (ids: ReadonlyArray<AssetId>) =>
    Effect.forEach(ids.filter(isDisk), checkFile, { concurrency: 16, discard: true });
  const intact = (ids: ReadonlyArray<AssetId>) =>
    Effect.filter(ids, (id) => checkFile(id).pipe(Effect.isSuccess), { concurrency: 16 });
  const original = (id: AssetId) =>
    Effect.fromNullishOr(sources.get(id)).pipe(Effect.mapError(() => "MediaGone" as const));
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
  const description = Effect.fnUntraced(function* (id: AssetId) {
    yield* original(id);
    const path = join(root, "descriptions", opaque(id) + ".json");
    const file = yield* read(path, Description).pipe(
      Effect.flatMap((item) =>
        item && item.description.assetId !== id
          ? Effect.fail("DamagedFile" as const)
          : Effect.succeed(item),
      ),
      Effect.catch((error) =>
        error === "DamagedFile"
          ? io(() => rename(path, path + "." + randomUUID() + ".damaged"))
          : Effect.fail(error),
      ),
    );
    return file ? [[id, file.description] as const] : [];
  });
  const descriptions = Effect.fnUntraced(function* (ids: ReadonlyArray<AssetId>) {
    // Listing a large album should not probe every possible description file.
    let wanted = [...new Set(ids)];
    if (wanted.length > 64) {
      const directory = join(root, "descriptions");
      const names = yield* io(async () => {
        await mkdir(directory, { recursive: true });
        return new Set(await readdir(directory));
      });
      wanted = wanted.filter((id) => names.has(opaque(id) + ".json"));
    }
    // A description of a file that is gone or has changed says nothing about what is there now.
    const found = yield* Effect.forEach(yield* intact(wanted), description, { concurrency: 16 });
    return new Map(found.flat());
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
      save(
        join(root, "descriptions"),
        opaque(description.assetId) + ".json",
        Description.make({ version: 1, description }),
      ),
  };
}
export type Store = ReturnType<typeof storage>;
