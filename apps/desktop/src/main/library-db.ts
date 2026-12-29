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
  DescriptionQuality,
  DescribedItem,
  DescribingState,
  LibraryPage,
  LibraryQuery,
  AssetId,
  Project,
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
  CREATE TEMP TABLE offered(id TEXT PRIMARY KEY) WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS refresh(id TEXT PRIMARY KEY) WITHOUT ROWID;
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

function matches(query: LibraryQuery, selection?: ReadonlyArray<AssetId>) {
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
    where.push("0");
  }
  if (tokens) {
    filter("words MATCH ?", tokens.map((word) => `"${word}"*`).join(" AND "));
  }
  filter("m.kind=?", query.kind);
  filter("m.quality=?", query.quality);
  const firstItemFilter = where.length;
  if (selection) {
    filter("i.id IN (SELECT value FROM json_each(?))", JSON.stringify(selection));
  }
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

  const sql = `FROM ${tokens ? "words CROSS JOIN moments m ON words.rowid=m.id" : "moments m"}
      JOIN ${selection || query.sourceId !== undefined ? "items" : "active"} i ON i.id=m.item
      ${where.length ? "WHERE " + where.join(" AND ") : ""}`;
  return { sql, args };
}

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
    prepareWrite("DELETE FROM refresh WHERE id=?").run(id);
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
  const hasItem = db.prepare("SELECT 1 FROM items WHERE id=?");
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
  function forgetRemoved() {
    forgetApprovals.run();
    db.exec("DELETE FROM refresh WHERE NOT EXISTS (SELECT 1 FROM members WHERE item=refresh.id)");
    db.exec("DELETE FROM offered WHERE NOT EXISTS (SELECT 1 FROM members WHERE item=offered.id)");
  }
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
      forgetRemoved();
    });
  }
  function countMatches(query: LibraryQuery) {
    const { sql, args } = matches(query);
    const row = db
      .prepare(`SELECT count(*) AS moments,count(distinct m.item) AS files ${sql}`)
      .get(...args);
    return { moments: Number(row?.["moments"]), files: Number(row?.["files"]) };
  }
  const fields =
    "m.item,m.startMs,coalesce(m.endMs,i.duration) AS endMs,m.kind,m.quality,m.summary";
  function search(query: LibraryQuery): Array<LibraryHit> {
    const { sql, args } = matches(query);
    return db
      .prepare(`SELECT ${fields} ${sql} LIMIT ? OFFSET ?`)
      .all(...args, query.limit ?? 50, query.offset ?? 0)
      .map((row) => decodeHit(row));
  }

  type Scope = Pick<Project, "sourceId" | "assetIds">;
  function summary({ sourceId, assetIds }: Scope, overview: boolean) {
    const scope =
      sourceId === undefined
        ? "items WHERE id IN (SELECT value FROM json_each(?))"
        : sourceId === null
          ? "active"
          : `items WHERE id IN (${activeSource})`;
    const args =
      sourceId === undefined ? [JSON.stringify(assetIds)] : sourceId === null ? [] : [sourceId];
    const items = `(SELECT id,mediaKind,captured,latitude,longitude FROM ${scope})`;
    const counts = db
      .prepare(`SELECT count(*) AS files, count(d.id) AS described
      FROM ${items} i LEFT JOIN descriptions d ON i.id=d.id`)
      .get(...args);
    const files = Number(counts?.["files"]);
    const described = Number(counts?.["described"]);
    const waiting = files - described;
    if (!overview) {
      return { waiting };
    }
    const kinds = db
      .prepare(`SELECT mediaKind, count(*) AS files, min(captured) AS earliest,
      max(captured) AS latest FROM ${items} GROUP BY mediaKind`)
      .all(...args);
    const places = db
      .prepare(`SELECT round(latitude,1) AS lat, round(longitude,1) AS lon,
      count(*) AS files FROM ${items} WHERE latitude IS NOT NULL AND longitude IS NOT NULL
      GROUP BY lat,lon ORDER BY files DESC LIMIT 8`)
      .all(...args);
    const sources =
      sourceId === undefined
        ? []
        : db
            .prepare(`SELECT substr(name,1,80) AS name,
      count(*) AS files FROM sources s JOIN members m ON s.id=m.source WHERE NOT unavailable
      ${sourceId === null ? "" : "AND s.id=?"} GROUP BY s.id ORDER BY files DESC LIMIT 12`)
            .all(...args);
    return { waiting, overview: { files, described, kinds, places, sources } };
  }

  // Rank narrow rows only. Fetch text and item metadata for just the requested page.
  function searchFilm(scope: Scope, query: LibraryQuery) {
    const { sourceId, assetIds } = scope;
    const { sql, args } = matches(
      { ...query, ...(typeof sourceId === "string" && { sourceId }) },
      sourceId === undefined ? assetIds : undefined,
    );
    const rows = db
      .prepare(`WITH ranked AS (
      SELECT m.id, i.cloud, m.quality='skip' AS skip, m.quality='strong' AS strong,
        row_number() OVER (PARTITION BY m.item ORDER BY m.quality='skip',m.quality='strong' DESC,m.startMs,m.id) AS position
        ${sql}
    ), page AS (
      SELECT * FROM ranked ORDER BY skip,cloud,position,strong DESC,id LIMIT ? OFFSET ?
    )
    SELECT counts.*, ${fields} FROM
      (SELECT count(*) AS moments,count(*) FILTER (WHERE position=1) AS files FROM ranked) counts
      LEFT JOIN page ON true LEFT JOIN moments m ON m.id=page.id LEFT JOIN items i ON i.id=m.item
      ORDER BY page.skip,page.cloud,page.position,page.strong DESC,page.id`)
      .all(...args, query.limit ?? 16, query.offset ?? 0);
    return {
      ...summary(scope, !query.text?.trim() && !query.offset),
      moments: Number(rows[0]?.["moments"]),
      files: Number(rows[0]?.["files"]),
      hits: rows.flatMap((row) => (row["item"] === null ? [] : [decodeHit(row)])),
    };
  }
  const find = db.prepare(
    "SELECT asset,document FROM active JOIN descriptions USING(id) WHERE id=?",
  );
  const membership = db.prepare(`SELECT 1 FROM members m JOIN sources s ON s.id=m.source
    WHERE m.item=? AND NOT s.unavailable AND (? IS NULL OR m.source=?)`);
  function includes(id: AssetId, sourceId: string | null) {
    return !!membership.get(id, sourceId, sourceId);
  }
  function read(ids: ReadonlyArray<AssetId>, sourceId: string | null = null): Array<DescribedItem> {
    return [...new Set(ids)].flatMap((id) => {
      if (sourceId !== null && !includes(id, sourceId)) {
        return [];
      }
      const row = find.get(id);
      return row
        ? [{ item: visible(row["asset"]), description: decodeDescription(row["document"]) }]
        : [];
    });
  }
  function sources() {
    return db
      .prepare(
        `SELECT s.*, count(m.item) AS count, coalesce(sum(i.cloud),0) AS cloud
        FROM sources s LEFT JOIN members m ON m.source=s.id LEFT JOIN items i ON i.id=m.item
        GROUP BY s.id ORDER BY s.rowid`,
      )
      .all()
      .map((row) => {
        const source = decodeSource(row["source"]);
        const info = S.decodeUnknownSync(LibrarySource)({
          ...row,
          kind: source._tag,
          ...(source._tag === "Album" && { albumId: source.albumId }),
          covers: db
            .prepare("SELECT item FROM members WHERE source=? LIMIT 3")
            .all(row["id"] ?? null)
            .map((cover) => cover["item"]),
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
  const queue = `SELECT i.*,d.id AS described,CASE
    WHEN i.id NOT IN (SELECT id FROM refresh) AND (d.version>? OR (d.version=? AND
      CASE ? WHEN 'high' THEN d.quality='high' WHEN 'automatic' THEN d.quality<>'quick' ELSE 1 END))
      THEN 'done'
    WHEN i.failed THEN 'failed'
    WHEN i.cloud AND NOT i.approved THEN 'cloud'
    ELSE 'waiting' END AS status FROM active i LEFT JOIN descriptions d ON i.id=d.id`;
  const parameters = (quality?: DescriptionQuality) => [
    DESCRIPTION_PROMPT_VERSION,
    DESCRIPTION_PROMPT_VERSION,
    quality ?? settings().options?.quality ?? "automatic",
  ];
  function list(page: LibraryPage) {
    return db
      .prepare(`SELECT asset,status,
      (SELECT json_extract(document,'$.summary') FROM descriptions WHERE id=q.id) AS summary
      FROM (${queue}) q WHERE 1
      ${page.media ? (page.media === "video" ? "AND mediaKind='video'" : "AND mediaKind<>'video'") : ""}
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
      .map((row) =>
        decodeEntry({
          item: visible(row["asset"]),
          status: row["status"],
          ...(row["summary"] !== null && { summary: row["summary"] }),
        }),
      );
  }
  function counts({ sourceId, quality }: { sourceId?: string; quality?: DescriptionQuality } = {}) {
    const totals = { done: 0, waiting: 0, cloud: 0, failed: 0, videos: 0, fromPhotos: 0, renew: 0 };
    for (const row of db
      .prepare(`SELECT status,count(*) AS n,sum(mediaKind='video') AS videos,
        sum(stamp IS NULL) AS photos,count(described) AS notes FROM (${queue})
        ${sourceId === undefined ? "" : `WHERE id IN (${activeSource})`} GROUP BY status`)
      .all(...parameters(quality), ...(sourceId === undefined ? [] : [sourceId]))) {
      const status = S.decodeUnknownSync(LibraryEntry.fields.status)(row["status"]);
      totals[status] = Number(row["n"]);
      totals.videos += Number(row["videos"]);
      totals.fromPhotos += Number(row["photos"]);
      if (status !== "done") {
        totals.renew += Number(row["notes"]);
      }
    }
    return totals;
  }
  // The dialog names one exact set. A rescan during confirmation cannot add to it.
  let offer: string | undefined;
  function offerDownloads(quality: DescriptionQuality) {
    db.exec("DELETE FROM offered");
    const result = prepareWrite(
      `INSERT INTO offered SELECT id FROM (${queue}) WHERE status='cloud'`,
    ).run(...parameters(quality));
    offer = randomUUID();
    return { token: offer, count: Number(result.changes) };
  }
  function acceptDownloads(token: string) {
    if (token !== offer) {
      throw new Error("Expired download offer");
    }
    offer = undefined;
    prepareWrite(`UPDATE items SET approved=1 WHERE id IN (SELECT id FROM offered)
      AND id IN (SELECT id FROM (${queue}) WHERE status='cloud')`).run(...parameters());
  }
  function state(
    current: ReadonlyArray<AssetId>,
    progress: DescribingState["progress"] = {},
    scanning = false,
  ): DescribingState {
    return { ...settings(), current, progress, scanning, ...counts() };
  }
  return {
    counts,
    countMatches,
    offerDownloads,
    acceptDownloads,
    describeAgain: (id: AssetId) => {
      prepareWrite(
        "INSERT OR IGNORE INTO refresh SELECT id FROM active JOIN descriptions USING(id) WHERE id=?",
      ).run(id);
    },
    refreshing: (id: AssetId) => !!db.prepare("SELECT 1 FROM refresh WHERE id=?").get(id),
    close: () => db.close(),
    description,
    stored,
    search,
    searchFilm,
    includes,
    hasSource: (id: string) => !!db.prepare("SELECT 1 FROM sources WHERE id=?").get(id),
    hasItem: (id: AssetId) => !!hasItem.get(id),
    // Older projects predate the items table. Their notes already have an FTS index.
    rememberItem,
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
        db.exec(
          "UPDATE settings SET paused='paused',options=NULL WHERE NOT EXISTS (SELECT 1 FROM sources)",
        );
        forgetRemoved();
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
