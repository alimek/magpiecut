import { mkdtemp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import {
  AlbumId,
  AssetId,
  DESCRIPTION_PROMPT_VERSION,
  needsDescription,
  ProjectId,
} from "@magpiecut/core";
import type { AssetDescription, MediaAsset, Project } from "@magpiecut/core";
import { Effect } from "effect";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { openLibrary } from "../src/main/library-db.ts";
import type { LibraryDatabase } from "../src/main/library-db.ts";
import { migrateDescriptions, opaque, storage } from "../src/main/storage.ts";

const clip = (name: string, cloud = false): MediaAsset => ({
  id: opaque("photos-local:" + name),
  filename: name + ".mov",
  source: { _tag: "Photos", localIdentifier: name },
  kind: "video",
  width: 800,
  height: 600,
  isFavorite: false,
  availability: cloud ? "cloudOnly" : "local",
  durationMs: 6000,
  capturedAt: "2026-06-01T10:00:00Z",
  location: { latitude: 52, longitude: 19 },
});
const boat = clip("boat");
const note = (assetId = boat.id): AssetDescription => ({
  assetId,
  describedAt: "2026-06-02",
  model: "example",
  promptVersion: DESCRIPTION_PROMPT_VERSION,
  summary: "Łódź na wodzie",
  details: "Słońce wschodzi za drzewami",
  inputQuality: "preview",
  moments: [
    { startMs: 100, endMs: 950, quality: "strong", summary: "Żółty żagiel" },
    { startMs: 2000, endMs: 3500, quality: "skip", summary: "Zbliżenie" },
  ],
});
const item = (asset: MediaAsset) => ({ asset, stamp: null });
const options = { tool: "claude", quality: "automatic", language: "en" } as const;
let root: string;
let db: LibraryDatabase;
const open = () => Effect.runPromise(openLibrary(root));
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "magpie-library-"));
  db = await open();
  db.add("all", { _tag: "Photos" }, "Photos");
});
afterEach(async () => {
  db.close();
  await rm(root, { recursive: true, force: true });
});

describe("library choices", () => {
  it("counts an item once, forgets removed choices and reuses their notes when chosen again", () => {
    db.add("second", { _tag: "Photos" }, "Photos");
    db.reconcile("all", [item(boat)]);
    db.reconcile("second", [item(boat)]);
    db.save(note());
    expect(db.state([]).done).toBe(1);
    db.reconcile("all", [item(clip("new"))]);
    expect(db.list({ sourceId: "all" }).map((entry) => entry.item.filename)).toEqual(["new.mov"]);
    expect(db.search({ sourceId: "all" })).toEqual([]);
    expect(db.search({ sourceId: "second" })).toHaveLength(2);
    db.remove("second");
    expect(db.read([boat.id])).toEqual([]);
    expect(db.search({})).toEqual([]);
    db.reconcile("all", [item(boat)]);
    expect(db.read([boat.id])[0]?.description).toEqual(note());
    db.unavailable("all");
    expect(db.list({})).toEqual([]);
    db.reconcile("all", [item(boat)]);
    expect(db.state([]).done).toBe(1);
  });

  it("refreshes the same descriptions as a film for each quality and prompt version", () => {
    db.reconcile("all", [item(boat)]);
    const version = DESCRIPTION_PROMPT_VERSION;
    for (const promptVersion of [version - 1, version, version + 1]) {
      for (const inputQuality of ["quick", "preview", "high"] as const) {
        const description = { ...note(), inputQuality, promptVersion };
        db.save(description);
        for (const quality of ["quick", "automatic", "high"] as const) {
          db.resume({ ...options, quality });
          expect(db.waiting(boat.id)).toBe(needsDescription(description, quality));
        }
      }
    }
  });

  it("pauses an older running queue before refresh and remembers an explicit restart", async () => {
    db.reconcile("all", [item(boat)]);
    const old = { ...note(), promptVersion: DESCRIPTION_PROMPT_VERSION - 1 };
    db.save(old);
    db.resume(options);
    db.close();
    const previous = new DatabaseSync(join(root, "library.sqlite"));
    previous.prepare("UPDATE settings SET promptVersion=?").run(old.promptVersion);
    previous.close();
    db = await open();
    expect(db.state([])).toMatchObject({ paused: "paused", waiting: 1, renew: 1, options });
    expect(db.description(boat.id)).toEqual(old);
    expect(db.search({ text: "zolty" })).toHaveLength(1);
    db.resume(options);
    db.save(note());
    db.close();
    db = await open();
    db.reconcile("all", [item(boat), item(clip("new"))]);
    expect(db.state([])).toMatchObject({ paused: null, waiting: 1, renew: 0, done: 1 });
  });

  it("only sends approximate positions and caches a separate name for each language", () => {
    const a = { ...boat, location: { latitude: 7.68123, longitude: 98.77234 } };
    const b = { ...clip("boat2"), location: { latitude: 7.68124, longitude: 98.77233 } };
    db.reconcile("all", [item(a), item(b)]);
    const [lookup] = db.locate([a], "pl");
    if (!lookup) {
      throw new Error("Missing lookup");
    }
    expect(lookup).toMatchObject({ latitude: 7.68, longitude: 98.77 });
    db.savePlace(lookup.area, { name: "Tajlandia" });
    expect(db.locate([b], "pl")).toEqual([]);
    expect(db.context(b.id).place).toBe("Tajlandia");
    expect(db.locate([b], "en")).toHaveLength(1);
    expect(db.context(b.id).place).toBeUndefined();
  });

  it("keeps only the context of chosen sources, even when the same item remains", () => {
    db.add("one", { _tag: "Album", albumId: AlbumId.make("one"), title: "Rejs" }, "Rejs");
    db.reconcile("all", [{ ...item(boat), context: { albums: ["Rejs", "Wakacje"] } }]);
    db.reconcile("one", [
      { ...item(boat), context: { albums: ["Rejs"], caption: "Poranek", keywords: ["Wyspy"] } },
    ]);
    db.save(note());
    expect(db.search({ text: "wakacje" })).toHaveLength(2);
    db.remove("all");
    expect(db.context(boat.id)).toEqual({
      albums: ["Rejs"],
      caption: "Poranek",
      keywords: ["Wyspy"],
    });
    expect(db.search({ text: "wakacje" })).toHaveLength(0);
    db.reconcile("one", [{ ...item(boat), context: { albums: ["Wycieczka"] } }]);
    expect(db.search({ text: "rejs" })).toHaveLength(0);
    expect(db.search({ text: "wyci" })).toHaveLength(2);
  });

  it("uses only the chosen folder name and ignores individual file names", () => {
    db.add("f", { _tag: "Folder", path: "private/trip" }, "trip");
    db.add("file", { _tag: "File", path: "private/trip/file.mov" }, "file.mov");
    db.reconcile("f", [item(boat)]);
    db.reconcile("file", [item(boat)]);
    expect(db.context(boat.id)).toEqual({ folders: ["trip"] });
  });

  it("only approves cloud items shown in this offer and still chosen", () => {
    const first = clip("first", true),
      second = clip("second", true),
      late = clip("late", true);
    db.reconcile("all", [first, second].map(item));
    const offer = db.offerDownloads("automatic");
    expect(offer.count).toBe(2);
    db.reconcile("all", [first, late].map(item));
    db.reconcile("all", [first, second, late].map(item));
    db.acceptDownloads(offer.token);
    expect(db.list({ status: "waiting" }).map((entry) => entry.item.id)).toEqual([first.id]);
    expect(db.state([]).cloud).toBe(2);
  });

  it("keeps the previous note searchable until a requested replacement succeeds", () => {
    db.reconcile("all", [item(boat)]);
    db.save(note());
    db.describeAgain(boat.id);
    expect(db.waiting(boat.id)).toBe(true);
    expect(db.read([boat.id])[0]?.description).toEqual(note());
    expect(db.countMatches({ text: "lodz" })).toEqual({ moments: 2, files: 1 });
    db.save({ ...note(), summary: "One new note" });
    expect(db.waiting(boat.id)).toBe(false);
    expect(db.list({ media: "video" })[0]?.summary).toBe("One new note");
    expect(db.list({ media: "photo" })).toEqual([]);
  });

  it("keeps a paused queue, unfinished work, and consent only for the chosen cloud item", async () => {
    const first = clip("first", true),
      second = clip("second", true);
    db.reconcile("all", [boat, first, clip("damaged")].map(item));
    const offer = db.offerDownloads("automatic");
    db.reconcile("all", [boat, first, second, clip("damaged")].map(item));
    expect(db.state([])).toMatchObject({ paused: "paused", waiting: 2, cloud: 2 });
    db.resume(options);
    db.acceptDownloads(offer.token);
    db.fail(clip("damaged").id);
    db.save(note());
    db.pause("limitReached");
    db.close();
    db = await open();
    expect(db.state([])).toMatchObject({
      paused: "limitReached",
      waiting: 1,
      cloud: 1,
      done: 1,
      failed: 1,
      options,
    });
    expect(db.waiting(first.id)).toBe(true);
    expect(db.waiting(second.id)).toBe(false);
    db.resume({ ...options, quality: "high" });
    expect(db.state([])).toMatchObject({ waiting: 3, cloud: 1, paused: null });
    db.reconcile("all", [item(second)]);
    db.reconcile("all", [item(first), item(clip("second"))]);
    expect(db.waiting(first.id)).toBe(false);
    expect(db.waiting(second.id)).toBe(true);
    db.close();
    db = await open();
    expect(db.state([])).toMatchObject({ paused: null, waiting: 1, cloud: 1 });
  });
});

describe("finding the exact moment", () => {
  it("finds late place names and album names together with the exact moment in both searches", async () => {
    db.reconcile("all", [{ ...item(boat), context: { albums: ["Letnie wyprawy"] } }]);
    db.save(note());
    const [request] = db.locate([boat], "en");
    if (!request) {
      throw new Error("Missing lookup");
    }
    const { area } = request;
    db.savePlace(area, { name: "Brzegi, Małopolska, Polska", timeZone: "Europe/Warsaw" });
    db.close();
    db = await open();
    expect(db.locate([boat], "en")).toEqual([]);
    expect(db.context(boat.id).timeZone).toBe("Europe/Warsaw");
    const scope = { sourceId: null, assetIds: [] };
    const query = {
      text: "polska malop brzegi wypraw zolty",
      quality: "strong",
      sourceId: "all",
    } as const;
    expect(db.search(query)).toHaveLength(1);
    expect(db.searchFilm(scope, query).hits).toEqual(db.search(query));
    expect(db.search({ ...query, quality: "skip" })).toHaveLength(0);
    expect(db.searchFilm(scope, {}).overview?.places).toEqual([
      { name: "Brzegi, Małopolska, Polska", files: 1 },
    ]);
    expect(db.description(boat.id)).toEqual(note());
    db.reconcile("all", [item({ ...boat, location: { latitude: 55, longitude: 10 } })]);
    expect(db.search({ text: "brzegi" })).toEqual([]);
  });

  it("matches words across fields and folds accents in either direction without interpreting syntax", () => {
    db.reconcile("all", [item(boat)]);
    db.save(note());
    const query = {
      text: 'lodz "slon" zol zag',
      kind: "scene",
      quality: "strong",
      mediaKind: "video",
      sourceId: "all",
      from: "2026-06",
      until: "2026-07",
      minDurationMs: 6000,
      maxDurationMs: 6000,
      place: { south: 51, north: 53, west: 18, east: 20 },
    } as const;
    expect(db.search(query)).toEqual([{ item: boat.id, kind: "scene", ...note().moments[0] }]);
    for (const filter of [
      { quality: "skip" },
      { kind: "speech" },
      { mediaKind: "photo" },
      { until: "2026-06" },
      { from: "2027" },
      { minDurationMs: 6001 },
      { maxDurationMs: 5999 },
      { place: { ...query.place, east: 18 } },
      { sourceId: "other" },
    ] as const) {
      expect(db.search({ ...query, ...filter })).toEqual([]);
    }
    const spoken = {
      ...note(),
      summary: "Lodz",
      details: "",
      moments: [{ startMs: 10, endMs: 700, summary: "Witaj", quality: "good", kind: "speech" }],
    } as const;
    db.save(spoken);
    expect(db.read([boat.id])[0]?.description).toEqual(spoken);
    expect(db.search({ text: "żół" })).toEqual([]);
    expect(db.search({ text: "Łódź wit", kind: "speech" })[0]).toMatchObject(spoken.moments[0]);
    expect(db.search({ text: '" * ?' })).toEqual([]);
  });
  it("gives a film only the chosen IDs and their full notes across result pages", async () => {
    const store = storage(root, db);
    const assets = Array.from({ length: 260 }, (_, i) => clip("clip" + i));
    db.reconcile("all", assets.map(item));
    db.importNotes(assets.map((asset) => note(asset.id)));
    const scope = { sourceId: null, assetIds: [] };
    const firstPage = await Effect.runPromise(store.search(scope, { text: "lodz" }));
    expect(firstPage).toMatchObject({ moments: 520, files: 260, waiting: 0 });
    expect(new Set(firstPage.hits.map((hit) => hit.item)).size).toBe(16);
    const lastPage = db.searchFilm(scope, { text: "lodz", offset: 517 });
    expect(lastPage.hits).toHaveLength(3);
    const [first] = assets;
    if (!first) {
      throw new Error("Missing clip");
    }
    expect(await Effect.runPromise(store.read([first.id, boat.id]))).toEqual([note(first.id)]);
    expect(db.search({ text: "lodz" })).toHaveLength(50);
    const page = db.list({ limit: 1 });
    expect(db.list({ afterId: page[0]?.item.id ?? boat.id, limit: 1 })).not.toEqual(page);
  });

  it("limits both the overview and the available moments to the film's scope", () => {
    const hill = clip("hill");
    db.add("hill", { _tag: "Photos" }, "Hill");
    db.reconcile("all", [item(boat), item(clip("waiting"))]);
    db.reconcile("hill", [item(hill)]);
    db.importNotes([note(), note(hill.id)]);
    const assetIds = [boat.id];
    const page = db.searchFilm({ sourceId: "hill", assetIds }, {});
    expect(page).toMatchObject({
      files: 1,
      moments: 2,
      waiting: 0,
      overview: { sources: [{ name: "Hill", files: 1 }] },
    });
    expect(page.hits.map((hit) => hit.item)).toEqual([hill.id, hill.id]);
    expect(db.searchFilm({ sourceId: null, assetIds }, { quality: "strong" })).toMatchObject({
      files: 2,
      moments: 2,
      waiting: 1,
    });
    db.remove("all");
    expect(db.searchFilm({ sourceId: "all", assetIds }, {}).hits).toEqual([]);
    expect(db.searchFilm({ assetIds }, {}).hits.map((hit) => hit.item)).toEqual([boat.id, boat.id]);
  });

  it("finds stills and old notes with no timed moments", () => {
    const still = { ...boat, kind: "photo", durationMs: 0 } as const;
    db.reconcile("all", [item(still)]);
    db.save({ ...note(), moments: [] });
    expect(db.search({ text: "wsch" })[0]).toMatchObject({
      startMs: 0,
      endMs: 0,
      summary: note().summary,
    });
  });
});

describe("moving existing films and notes", () => {
  it("resumes a partial import, leaves newer notes alone and reopens the unchanged project", async () => {
    const dir = join(root, "descriptions");
    const id = ProjectId.make("old");
    const project: Project = {
      schemaVersion: 1,
      id,
      name: "Trip",
      conversation: [{ request: "What do you see?", reply: "A boat.", from: null }],
      assetIds: [boat.id],
      cuts: [],
      frameRate: { numerator: 25, denominator: 1 },
      width: 1920,
      height: 1080,
      brief: { prompt: "Water", pace: "calm", aspectRatio: "16:9", voiceLanguage: "none" },
    };
    const folder = join(root, "projects", opaque(id));
    await mkdir(folder, { recursive: true });
    const path = join(folder, "project.json");
    const original = JSON.stringify({
      version: 1,
      project,
      sources: [AssetId.make("photos-local:boat")],
    });
    await writeFile(path, original);
    await mkdir(dir);
    const notes = [note(), ...Array.from({ length: 100 }, (_, i) => note(opaque("item" + i)))];
    await Promise.all(
      notes.map((description) =>
        writeFile(
          join(dir, opaque(description.assetId) + ".json"),
          JSON.stringify({ version: 1, description }),
        ),
      ),
    );
    // Make a read fail in the second batch, then reopen the database in a new session.
    const unreadable = join(dir, "f".repeat(64) + ".json");
    await mkdir(unreadable);
    const interrupted = await Effect.runPromise(Effect.result(migrateDescriptions(root, db)));
    expect(interrupted._tag).toBe("Failure");
    expect(db.migrated()).toBe(false);
    expect(notes.filter((n) => db.description(n.assetId))).toHaveLength(64);
    await rm(unreadable, { recursive: true });
    const updated = { ...note(), summary: "An updated description" };
    db.save(updated);
    db.close();
    db = await open();
    await Effect.runPromise(migrateDescriptions(root, db));
    expect(notes.map((n) => db.description(n.assetId))).toEqual([updated, ...notes.slice(1)]);
    const store = storage(root, db);
    expect(await Effect.runPromise(store.get(id))).toMatchObject(project);
    expect((await Effect.runPromise(store.descriptions([boat.id]))).get(boat.id)).toEqual(updated);
    expect(await readFile(path, "utf8")).toBe(original);
    expect(await readdir(dir)).toHaveLength(notes.length);
    expect(db.migrated()).toBe(true);
  });

  it("sets a damaged database aside byte for byte", async () => {
    db.close();
    const damaged = "unreadable".repeat(200);
    await writeFile(join(root, "library.sqlite"), damaged);
    db = await open();
    const [backup] = (await readdir(root)).filter((name) => name.endsWith(".damaged"));
    expect(await readFile(join(root, backup ?? ""), "utf8")).toBe(damaged);
    expect(db.list({})).toEqual([]);
  });
});
