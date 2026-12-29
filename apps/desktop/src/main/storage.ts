import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, readdir, rename, writeFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { ToolChoice, AssetDescription, AssetId, Project } from "@magpiecut/core";
import type { ProjectId, MediaAsset, Cut } from "@magpiecut/core";
import { Effect, Schema as S } from "effect";

export const io = <A>(run: () => Promise<A>) =>
  Effect.tryPromise({ try: run, catch: () => "StorageFailed" as const });
export const opaque = (value: string) =>
  AssetId.make(createHash("sha256").update(value).digest("hex"));
const File = S.Struct({ version: S.Literal(1), project: Project, sources: S.Array(AssetId) });
const Description = S.Struct({ version: S.Literal(1), description: AssetDescription });
const read = <A, I>(file: string, schema: S.Codec<A, I>) =>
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
    return yield* Effect.try({
      try: () => S.decodeUnknownSync(schema)(JSON.parse(data)),
      catch: () => "DamagedFile" as const,
    });
  });

const save = (directory: string, name: string, value: unknown) =>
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
const references = (project: Project) => [
  ...new Set([...project.assetIds, ...project.cuts.flatMap(usedIds)]),
];

const Preferences = S.Struct({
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
  const sources = new Map<AssetId, AssetId>();
  const assets = new Map<AssetId, MediaAsset>();
  const remember = (source: AssetId) => {
    const id = opaque(source);
    sources.set(id, source);
    return id;
  };
  const register = (asset: MediaAsset) => {
    const id = remember(asset.id);
    const item = { ...asset, id };
    assets.set(id, item);
    return item;
  };
  const original = (id: AssetId) =>
    Effect.fromNullishOr(sources.get(id)).pipe(Effect.mapError(() => "MediaGone" as const));
  const directory = (id: ProjectId) => join(root, "projects", opaque(id));
  const load = Effect.fnUntraced(function* (dir: string) {
    const file = yield* read(join(dir, "project.json"), File);
    if (!file) {
      return yield* Effect.fail("ProjectMissing" as const);
    }
    const known = new Set(file.sources.map(opaque));
    if (
      directory(file.project.id) !== dir ||
      references(file.project).some((id) => !known.has(id))
    ) {
      return yield* Effect.fail("DamagedFile" as const);
    }
    file.sources.forEach(remember);
    return file.project;
  });
  const listProjects = Effect.gen(function* () {
    const folder = join(root, "projects");
    const names = yield* io(async () => {
      await mkdir(folder, { recursive: true });
      return readdir(folder, { withFileTypes: true });
    });
    const projects: Array<Project> = [];
    let damagedCount = 0;
    for (const entry of names) {
      if (!entry.isDirectory() || !/^[a-f0-9]{64}$/u.test(entry.name)) {
        continue;
      }
      const project = yield* load(join(folder, entry.name)).pipe(
        Effect.catch((error) =>
          error === "StorageFailed" ? Effect.fail(error) : Effect.succeed(undefined),
        ),
      );
      if (project) {
        projects.push(publicProject(project));
      } else {
        damagedCount++;
      }
    }
    return { projects, damagedCount };
  });
  const write = Effect.fnUntraced(function* (project: Project) {
    const refs = yield* Effect.forEach(references(project), original);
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
  const descriptions = (ids: ReadonlyArray<AssetId>) =>
    Effect.forEach(new Set(ids), description, { concurrency: 16 }).pipe(
      Effect.map((found) => new Map(found.flat())),
    );
  return {
    preferences: read(join(root, "tools.json"), Preferences).pipe(
      Effect.map((value) => value ?? Preferences.make({})),
    ),
    savePreferences: (value: Preferences) => save(root, "tools.json", value),
    directory,
    assets,
    original,
    register,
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
