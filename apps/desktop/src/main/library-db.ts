import { randomUUID } from "node:crypto";
import { rename } from "node:fs/promises";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import {
  AssetDescription,
  DESCRIPTION_PROMPT_VERSION,
  DescribingOptions,
  LibraryEntry,
  LibraryHit,
  LibrarySource,
  MediaAsset,
  PauseReason,
  PhotosSource,
} from "@magpiecut/core";
import type {
  DescribedItem,
  DescribingState,
  LibraryPage,
  LibraryQuery,
  AssetId,
} from "@magpiecut/core";
import { Effect, Schema as S } from "effect";

export const Source = S.Union([
  PhotosSource,
  S.TaggedStruct("Folder", { path: S.String }),
  S.TaggedStruct("File", { path: S.String }),
]);
export type Source = typeof Source.Type;
export const database = <A>(run: () => A) =>
  Effect.try({ try: run, catch: () => "StorageFailed" as const });

const schema = `
  PRAGMA foreign_keys=ON;
  CREATE TABLE IF NOT EXISTS sources(
    id TEXT PRIMARY KEY, source TEXT NOT NULL, name TEXT NOT NULL, unavailable INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS items(
    id TEXT PRIMARY KEY, asset TEXT NOT NULL, stamp TEXT, mediaKind TEXT NOT NULL, captured TEXT,
    duration INTEGER NOT NULL, latitude REAL, longitude REAL, cloud INTEGER NOT NULL,
    approved INTEGER NOT NULL DEFAULT 0, failed INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS members(
    source TEXT REFERENCES sources(id) ON DELETE CASCADE,
    item TEXT REFERENCES items(id), PRIMARY KEY(source,item)
  ) WITHOUT ROWID;
  CREATE INDEX IF NOT EXISTS byItem ON members(item);
  CREATE TABLE IF NOT EXISTS descriptions(
    id TEXT PRIMARY KEY, document TEXT NOT NULL, version INTEGER NOT NULL, quality TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS noteStatus ON descriptions(id,version,quality);
  CREATE TABLE IF NOT EXISTS moments(
    id INTEGER PRIMARY KEY, item TEXT NOT NULL REFERENCES descriptions(id),
    startMs INTEGER NOT NULL, endMs INTEGER, kind TEXT NOT NULL, quality TEXT NOT NULL, summary TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS byDescription ON moments(item);
  CREATE INDEX IF NOT EXISTS byKind ON moments(kind,quality);
  CREATE INDEX IF NOT EXISTS byQuality ON moments(quality);
  CREATE VIRTUAL TABLE IF NOT EXISTS words USING fts5(
    text, content='', contentless_delete=1, prefix='2 3 4', detail=none
  );
  CREATE TABLE IF NOT EXISTS settings(
    id INTEGER PRIMARY KEY CHECK(id=1), options TEXT, paused TEXT DEFAULT 'paused', migrated INTEGER DEFAULT 0
  );
  INSERT OR IGNORE INTO settings(id) VALUES(1);
  CREATE VIEW IF NOT EXISTS active AS
    SELECT i.* FROM items i WHERE EXISTS (
      SELECT 1 FROM members m JOIN sources s ON s.id=m.source WHERE m.item=i.id AND NOT s.unavailable
    );
`;

// Don't mistake a busy disk, a permission failure or a newer schema for corruption.
async function openFile(path: string) {
  const db = new DatabaseSync(path);
  try {
    const status = db.prepare("PRAGMA quick_check(1)").get();
    if (status?.["quick_check"] === "ok") {
      return db;
    }
  } catch (error) {
    db.close();
    if (!(
      error instanceof Error &&
      "errcode" in error &&
      typeof error.errcode === "number" &&
      [11, 26].includes(error.errcode & 255)
    )) {
      throw error;
    }
  }
  if (db.isOpen) {
    db.close();
  }
  const backup = path + "." + randomUUID() + ".damaged";
  await rename(path, backup);
  for (const suffix of ["-wal", "-shm", "-journal"]) {
    await rename(path + suffix, backup + suffix).catch((error: unknown) => {
      if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) {
        throw error;
      }
    });
  }
  return new DatabaseSync(path);
}
export const openLibrary = (root: string) =>
  Effect.tryPromise({
    try: async () => {
      const db = await openFile(join(root, "library.sqlite"));
      try {
        db.exec(schema);
        return libraryDatabase(db);
      } catch (error) {
        db.close();
        throw error;
      }
    },
    catch: () => "StorageFailed" as const,
  });

const decodeAsset = S.decodeUnknownSync(S.fromJsonString(MediaAsset));
const decodeOptions = S.decodeUnknownSync(S.NullOr(S.fromJsonString(DescribingOptions)));
const decodePause = S.decodeUnknownSync(S.NullOr(PauseReason));
const decodeSource = S.decodeUnknownSync(S.fromJsonString(Source));
const parseDocument = S.decodeUnknownSync(S.fromJsonString(S.Unknown));
const isDescription = S.is(AssetDescription);
function decodeDescription(value: unknown) {
  const document = parseDocument(value);
  // Keep fields added by a newer writer when the known fields are still valid.
  if (!isDescription(document)) {
    throw new Error("Damaged description");
  }
  return document;
}
const decodeHit = S.decodeUnknownSync(LibraryHit);
const decodeEntry = S.decodeUnknownSync(LibraryEntry);
const visible = (value: unknown) => {
  const item = decodeAsset(value);
  return { ...item, source: item.source._tag };
};
const fold = (text: string) =>
  text.toLowerCase().normalize("NFD").replaceAll(/\p{M}/gu, "").replaceAll("ł", "l");

const activeSource =
  "SELECT item FROM members JOIN sources ON sources.id=members.source WHERE members.source=? AND NOT unavailable";

function libraryDatabase(db: DatabaseSync) {
  // FTS5 writes to shadow tables. Even a subsequent unrelated UPDATE can return their
  // last row ID from run(), outside the range Node can safely represent as a number.
  function prepareWrite(sql: string) {
    const statement = db.prepare(sql);
    statement.setReadBigInts(true);
    return statement;
  }
  function transaction<A>(run: () => A) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const result = run();
      db.exec("COMMIT");
      return result;
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }
  const lookup = db.prepare("SELECT document FROM descriptions WHERE id=?");
  const description = (id: AssetId) => {
    const row = lookup.get(id);
    return row && decodeDescription(row["document"]);
  };
  const write = prepareWrite("INSERT OR REPLACE INTO descriptions VALUES(?,?,?,?)");
  const clearText = prepareWrite(
    "DELETE FROM words WHERE rowid IN (SELECT id FROM moments WHERE item=?)",
  );
  const clearMoments = prepareWrite("DELETE FROM moments WHERE item=?");
  const addMoment = prepareWrite(
    "INSERT INTO moments(item,startMs,endMs,kind,quality,summary) VALUES(?,?,?,?,?,?)",
  );
  const index = prepareWrite("INSERT INTO words(rowid,text) VALUES(?,?)");
  const completed = prepareWrite("UPDATE items SET failed=0, approved=0 WHERE id=?");
  function put(note: AssetDescription) {
    const { assetId: id, summary, details, moments } = note;
    clearText.run(id);
    clearMoments.run(id);
    write.run(id, JSON.stringify(note), note.promptVersion ?? 0, note.inputQuality);
    const context = fold(summary + " " + details);
    // Stills and old notes with no ranges have one whole-item match.
    for (const moment of moments.length
      ? moments
      : [{ startMs: 0, endMs: null, summary, quality: "good", kind: "scene" }]) {
      const kind = moment.kind ?? "scene";
      const { lastInsertRowid } = addMoment.run(
        id,
        moment.startMs,
        moment.endMs,
        kind,
        moment.quality,
        moment.summary,
      );
      index.run(lastInsertRowid, context + " " + fold(moment.summary));
    }
    completed.run(id);
  }

  const saveItem = prepareWrite(`INSERT INTO items
    (id,asset,stamp,mediaKind,captured,duration,latitude,longitude,cloud) VALUES(?,?,?,?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET asset=excluded.asset, mediaKind=excluded.mediaKind,
      captured=excluded.captured,duration=excluded.duration,latitude=excluded.latitude,
      longitude=excluded.longitude,cloud=excluded.cloud,
      failed=CASE WHEN items.cloud<>excluded.cloud THEN 0 ELSE items.failed END
    WHERE items.asset<>excluded.asset`);
  function rememberItem(asset: MediaAsset, stamp: string | null) {
    saveItem.run(
      asset.id,
      JSON.stringify(asset),
      stamp,
      asset.kind,
      asset.capturedAt ?? null,
      asset.durationMs ?? 0,
      asset.location?.latitude ?? null,
      asset.location?.longitude ?? null,
      Number(asset.availability === "cloudOnly"),
    );
  }
  const link = prepareWrite("INSERT OR IGNORE INTO members VALUES(?,?)");
  const findItem = db.prepare("SELECT asset,stamp FROM items WHERE id=?");
  function stored(id: AssetId) {
    const row = findItem.get(id);
    if (!row) {
      return undefined;
    }
    return {
      asset: decodeAsset(row["asset"]),
      stamp: S.decodeUnknownSync(S.NullOr(S.String))(row["stamp"]),
    };
  }
  const forgetApprovals = prepareWrite(
    "UPDATE items SET approved=0, failed=0 WHERE (approved OR failed) AND NOT EXISTS (SELECT 1 FROM members WHERE item=items.id)",
  );
  function reconcile(
    id: string,
    items: ReadonlyArray<{ asset: MediaAsset; stamp: string | null }>,
  ) {
    transaction(() => {
      if (!db.prepare("SELECT 1 FROM sources WHERE id=?").get(id)) {
        return;
      }
      prepareWrite("UPDATE sources SET unavailable=0 WHERE id=?").run(id);
      const old = new Set(
        db
          .prepare("SELECT item FROM members WHERE source=?")
          .all(id)
          .map((row) => String(row["item"])),
      );
      for (const { asset, stamp } of items) {
        rememberItem(asset, stamp);
        if (!old.delete(asset.id)) {
          link.run(id, asset.id);
        }
      }
      const unlink = prepareWrite("DELETE FROM members WHERE source=? AND item=?");
      for (const item of old) {
        unlink.run(id, item);
      }
      forgetApprovals.run();
    });
  }
  function matches(query: LibraryQuery) {
    const where: Array<string> = [];
    const args: Array<string | number> = [];
    function filter(sql: string, value: string | number | undefined) {
      if (value !== undefined) {
        where.push(sql);
        args.push(value);
      }
    }
    const tokens = fold(query.text ?? "").match(/[\p{L}\p{N}]+/gu);
    if (query.text?.trim() && !tokens) {
      return [];
    }
    if (tokens) {
      filter("words MATCH ?", tokens.map((word) => `"${word}"*`).join(" AND "));
    }
    filter("m.kind=?", query.kind);
    filter("m.quality=?", query.quality);
    const firstItemFilter = where.length;
    filter(`i.id IN (${activeSource})`, query.sourceId);
    filter("i.mediaKind=?", query.mediaKind);
    filter("i.captured>=?", query.from);
    filter("i.captured<?", query.until);
    filter("i.duration>=?", query.minDurationMs);
    filter("i.duration<=?", query.maxDurationMs);
    filter("i.latitude>=?", query.place?.south);
    filter("i.latitude<=?", query.place?.north);
    filter("i.longitude>=?", query.place?.west);
    filter("i.longitude<=?", query.place?.east);
    // Evaluate restrictive metadata once per item, not once for every matching word occurrence.
    if (where.length > firstItemFilter) {
      const conditions = where.splice(firstItemFilter);
      where.push(`m.item IN (SELECT id FROM items i WHERE ${conditions.join(" AND ")})`);
    }

    const sql = `SELECT m.item,m.startMs,coalesce(m.endMs,i.duration) AS endMs,m.kind,m.quality,m.summary
      FROM ${tokens ? "words CROSS JOIN moments m ON words.rowid=m.id" : "moments m"}
      JOIN active i ON i.id=m.item
      ${where.length ? "WHERE " + where.join(" AND ") : ""} LIMIT ? OFFSET ?`;
    return db.prepare(sql).iterate(...args, query.limit ?? 50, query.offset ?? 0);
  }
  function search(query: LibraryQuery): Array<LibraryHit> {
    return Array.from(matches(query), (row) => decodeHit(row));
  }
  // The chat driver pages after matching references against a film. Yield while collecting a
  // broad query so the main process can keep responding, and close the cursor on interruption.
  const searchFilm = (text: string) =>
    Effect.scoped(
      Effect.gen(function* () {
        const rows = yield* Effect.acquireRelease(
          database(() => matches({ text, limit: -1 })[Symbol.iterator]()),
          (iterator) =>
            Effect.sync(() => {
              iterator.return?.();
            }),
        );
        const hits: Array<LibraryHit> = [];
        for (;;) {
          const ended = yield* database(() => {
            for (let i = 0; i < 500; i++) {
              const row = rows.next();
              if (row.done) {
                return true;
              }
              hits.push(decodeHit(row.value));
            }
            return false;
          });
          if (ended) {
            return hits;
          }
          yield* Effect.yieldNow;
        }
      }),
    );
  const find = db.prepare(
    "SELECT asset,document FROM active JOIN descriptions USING(id) WHERE id=?",
  );
  function read(ids: ReadonlyArray<AssetId>): Array<DescribedItem> {
    return [...new Set(ids)].flatMap((id) => {
      const row = find.get(id);
      return row
        ? [{ item: visible(row["asset"]), description: decodeDescription(row["document"]) }]
        : [];
    });
  }
  function sources() {
    return db
      .prepare(
        `SELECT *, (SELECT count(*) FROM members WHERE source=sources.id) AS count FROM sources`,
      )
      .all()
      .map((row) => {
        const source = decodeSource(row["source"]);
        const info = S.decodeUnknownSync(LibrarySource)({
          ...row,
          kind: source._tag,
          unavailable: !!row["unavailable"],
        });
        return { source, info };
      });
  }
  function settings() {
    const row = db.prepare("SELECT * FROM settings").get();
    return { options: decodeOptions(row?.["options"]), paused: decodePause(row?.["paused"]) };
  }
  // An interrupted item is still waiting. Saving its note and completing it are one commit.
  const queue = `SELECT i.*,CASE
    WHEN d.version>? OR (d.version=? AND
      CASE ? WHEN 'high' THEN d.quality='high' WHEN 'automatic' THEN d.quality<>'quick' ELSE 1 END)
      THEN 'done'
    WHEN i.failed THEN 'failed'
    WHEN i.cloud AND NOT i.approved THEN 'cloud'
    ELSE 'waiting' END AS status FROM active i LEFT JOIN descriptions d ON i.id=d.id`;
  const parameters = () => [
    DESCRIPTION_PROMPT_VERSION,
    DESCRIPTION_PROMPT_VERSION,
    settings().options?.quality ?? "automatic",
  ];
  function list(page: LibraryPage) {
    return db
      .prepare(`SELECT asset,status FROM (${queue}) WHERE 1
      ${page.sourceId === undefined ? "" : `AND id IN (${activeSource})`}
      ${page.afterId === undefined ? "" : "AND id>?"}
      ${page.status ? "AND status=?" : ""} ORDER BY id LIMIT ? OFFSET ?`)
      .all(
        ...parameters(),
        ...(page.sourceId === undefined ? [] : [page.sourceId]),
        ...(page.afterId === undefined ? [] : [page.afterId]),
        ...(page.status ? [page.status] : []),
        page.limit ?? 50,
        page.offset ?? 0,
      )
      .map((row) => decodeEntry({ item: visible(row["asset"]), status: row["status"] }));
  }
  function state(
    current: ReadonlyArray<AssetId>,
    progress: DescribingState["progress"] = {},
  ): DescribingState {
    const counts = { done: 0, waiting: 0, cloud: 0, failed: 0 };
    for (const row of db
      .prepare(`SELECT status,count(*) AS n FROM (${queue}) GROUP BY status`)
      .all(...parameters())) {
      counts[S.decodeUnknownSync(LibraryEntry.fields.status)(row["status"])] = Number(row["n"]);
    }
    return { ...settings(), current, progress, ...counts };
  }
  return {
    close: () => db.close(),
    description,
    stored,
    search,
    searchFilm,
    read,
    sources,
    reconcile,
    list,
    state,
    settings,
    waiting: (id: AssetId) =>
      !!db
        .prepare(`SELECT 1 FROM (${queue}) WHERE id=? AND status='waiting'`)
        .get(...parameters(), id),
    migrated: () => !!db.prepare("SELECT migrated FROM settings").get()?.["migrated"],
    finishMigration: () => {
      db.exec("UPDATE settings SET migrated=1");
    },
    importNotes: (notes: ReadonlyArray<AssetDescription>) =>
      transaction(() => {
        for (const note of notes) {
          if (!lookup.get(note.assetId)) {
            put(note);
          }
        }
      }),
    save: (note: AssetDescription, asset?: MediaAsset, stamp: string | null = null) =>
      transaction(() => {
        if (asset) {
          rememberItem(asset, stamp);
        }
        put(note);
      }),
    add: (id: string, source: Source, name: string) => {
      prepareWrite("INSERT OR IGNORE INTO sources(id,source,name) VALUES(?,?,?)").run(
        id,
        JSON.stringify(source),
        name,
      );
    },
    unavailable: (id: string) => {
      prepareWrite("UPDATE sources SET unavailable=1 WHERE id=?").run(id);
    },
    remove: (id: string) =>
      transaction(() => {
        prepareWrite("DELETE FROM sources WHERE id=?").run(id);
        forgetApprovals.run();
      }),
    approve: (ids: ReadonlyArray<AssetId>) =>
      transaction(() => {
        const approve = prepareWrite(
          "UPDATE items SET approved=1,failed=0 WHERE cloud AND id=? AND EXISTS (SELECT 1 FROM active WHERE active.id=items.id)",
        );
        for (const id of ids) {
          approve.run(id);
        }
      }),
    pause: (reason: PauseReason) => {
      prepareWrite("UPDATE settings SET paused=?").run(reason);
    },
    resume: (options: DescribingOptions) =>
      transaction(() => {
        prepareWrite("UPDATE settings SET paused=NULL, options=?").run(JSON.stringify(options));
        db.exec("UPDATE items SET failed=0");
      }),
    fail: (id: AssetId) => {
      prepareWrite("UPDATE items SET failed=1 WHERE id=?").run(id);
    },
  };
}
export type LibraryDatabase = ReturnType<typeof libraryDatabase>;
