import { randomUUID } from "node:crypto";
import { openAsBlob } from "node:fs";
import { readFile, rm, stat } from "node:fs/promises";
import { extname, join } from "node:path";

import { AssetId } from "@magpiecut/core";
import type { MediaAsset } from "@magpiecut/core";
import type { MediaLibrary } from "@magpiecut/photos";
import { Effect, Exit, Semaphore } from "effect";
import { recordError } from "./error-log";
import { opaque } from "./storage";
import type { Store } from "./storage";

const mime = new Map(
  Object.entries({
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
    ".mov": "video/quicktime",
    ".m4v": "video/mp4",
    ".mp4": "video/mp4",
    ".webm": "video/webm",
    ".wav": "audio/wav",
    ".mp3": "audio/mpeg",
    ".m4a": "audio/mp4",
    ".aac": "audio/aac",
  }),
);
async function serve(file: string, request: Request) {
  const { size } = await stat(file);
  const headers = new Headers({
    "Accept-Ranges": "bytes",
    "Content-Type": mime.get(extname(file).toLowerCase()) ?? "application/octet-stream",
    "X-Content-Type-Options": "nosniff",
    "Access-Control-Allow-Origin": "*",
  });
  const range = request.headers.get("Range");
  let start = 0,
    end = size - 1;
  if (range !== null) {
    const parts = /^bytes=(\d*)-(\d*)$/u.exec(range);
    if (parts) {
      start = parts[1] ? Number(parts[1]) : Math.max(0, size - Number(parts[2]));
      end = parts[1] && parts[2] ? Math.min(end, Number(parts[2])) : end;
    }
    if (!parts || start > end || start >= size) {
      return new Response(null, { status: 416, headers: { "Content-Range": "bytes */" + size } });
    }
    headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
  }
  headers.set("Content-Length", String(end - start + 1));
  const body =
    request.method === "HEAD" || size === 0 ? null : (await openAsBlob(file)).slice(start, end + 1);
  return new Response(body, { status: range === null ? 200 : 206, headers });
}

const picture = (svg: string) =>
  new Response(svg, { headers: { "Content-Type": "image/svg+xml" } });
const BLACK_PICTURE =
  '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="100%" height="100%" fill="black"/></svg>';
/** A crossed-out picture in the middle of a frame of any shape. */
const LOST_PICTURE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240">
<rect x="-2400" y="-2400" width="5040" height="5040" fill="#141414"/>
<g fill="none" stroke="#6b6b6b" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" transform="translate(84 84) scale(3)">
<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m3 16 5-5 9 9M14 13l2-2 5 5M2 2l20 20"/></g></svg>`;

/** About 200 MB on disk. Scrolling through a large library must not fill it. */
const MOST_THUMBNAILS = 2000;

/** Work the app waits for before it quits. */
type Track = <A>(work: Promise<A>) => Promise<A>;

export function media(store: Store, library: MediaLibrary["Service"], scratch: string) {
  type File = { make: Effect.Effect<string, unknown>; source?: AssetId; made?: Promise<string> };
  const files = new Map<string, File>();
  /**
   * An address for a file that is made when the window first asks for it, and kept until we quit.
   * `source` is the item it shows: nothing is served once that file on disk was changed.
   */
  const lazyUrl = (name: string, make: Effect.Effect<string, unknown>, source?: AssetId) => {
    const key = opaque(name);
    if (!files.has(key)) {
      files.set(key, { make, ...(source && { source }) });
    }
    return "magpie-media://play/" + key;
  };
  const url = (file: string, source?: AssetId) => lazyUrl(file, Effect.succeed(file), source);
  const open = async (file: File, signal: AbortSignal, track: Track) => {
    if (file.source) {
      await Effect.runPromise(store.checkFile(file.source));
    }
    if (!file.made) {
      file.made = track(Effect.runPromise(file.make, { signal }));
      file.made.catch((error: unknown) => {
        // The next request tries again.
        delete file.made;
        if (!signal.aborted) {
          recordError("preview", error);
        }
      });
    }
    return file.made;
  };
  const metadata = Effect.fnUntraced(function* (ids: ReadonlyArray<AssetId>, refresh = false) {
    const unique = [...new Set(ids)];
    const missing = unique.filter((id) => !store.isDisk(id) && (refresh || !store.assets.has(id)));
    if (missing.length) {
      const originals = (yield* Effect.forEach(missing, store.original)).filter(
        (source) => typeof source === "string",
      );
      const found = yield* library.getAssets(originals);
      for (const id of missing) {
        store.assets.delete(id);
      }
      found.forEach(store.register);
    }
    return unique.flatMap((id) => store.assets.get(id) ?? []);
  });
  // Showing the selection needs only saved metadata. Validate files when their content is used.
  const get = (ids: ReadonlyArray<AssetId>, refresh = false) =>
    store.checkFiles([...new Set(ids)]).pipe(Effect.andThen(metadata(ids, refresh)));
  /** The one used last is at the end. */
  const thumbnails = new Map<AssetId, string>();
  const keepThumbnail = (id: AssetId, file: string) => {
    thumbnails.delete(id);
    thumbnails.set(id, file);
    const [oldest] = thumbnails;
    if (oldest && thumbnails.size > MOST_THUMBNAILS) {
      thumbnails.delete(oldest[0]);
      void rm(oldest[1], { force: true }).catch((error: unknown) => recordError("preview", error));
    }
  };
  const slots = Semaphore.makeUnsafe(4);
  type Task = { file: Promise<string | undefined>; stop: AbortController; viewers: number };
  const tasks = new Map<AssetId, Task>();
  const thumbnail = Effect.fnUntraced(function* (id: AssetId) {
    yield* store.checkFile(id);
    const cached = thumbnails.get(id);
    if (cached) {
      keepThumbnail(id, cached);
      return cached;
    }
    const [asset] = yield* get([id]);
    if (!asset) {
      return yield* Effect.fail("MediaGone");
    }
    const file = join(scratch, randomUUID() + ".jpg");
    yield* library.writePreview(asset, file, { maxPixels: 640 });
    keepThumbnail(id, file);
    return file;
  });
  const start = (id: AssetId, signal: AbortSignal, track: Track) => {
    const stop = new AbortController();
    const work = Effect.runPromiseExit(thumbnail(id).pipe(Semaphore.withPermit(slots)), {
      signal: AbortSignal.any([signal, stop.signal]),
    });
    const file = track(work).then((result) => {
      forget(id, task);
      return Exit.isSuccess(result) ? result.value : undefined;
    });
    const task: Task = { file, stop, viewers: 0 };
    tasks.set(id, task);
    return task;
  };
  const forget = (id: AssetId, task: Task) => {
    if (tasks.get(id) === task) {
      tasks.delete(id);
    }
  };
  /**
   * Answers before the picture is ready. Electron says that the window no longer wants a picture
   * only through a body it is already reading.
   */
  const serveThumbnail = (id: AssetId, signal: AbortSignal, track: Track) => {
    const task = tasks.get(id) ?? start(id, signal, track);
    task.viewers++;
    const body = new ReadableStream<Uint8Array>({
      async start(controller) {
        const file = await task.file;
        if (!file) {
          throw new Error("No thumbnail");
        }
        controller.enqueue(await readFile(file));
        controller.close();
      },
      cancel() {
        task.viewers--;
        if (task.viewers === 0) {
          forget(id, task);
          task.stop.abort();
        }
      },
    });
    return new Response(body, { headers: { "Content-Type": "image/jpeg" } });
  };
  const handle = async (request: Request, signal: AbortSignal, track: Track) => {
    const { hostname, pathname } = new URL(request.url);
    const key = pathname.slice(1);
    if (hostname === "placeholder" && key === "video") {
      return picture(BLACK_PICTURE);
    }
    if (hostname === "placeholder" && key === "lost") {
      return picture(LOST_PICTURE);
    }
    if (request.method === "GET" && hostname === "thumbnail" && /^[a-f0-9]{64}$/u.test(key)) {
      const id = AssetId.make(key);
      return Exit.isSuccess(await Effect.runPromiseExit(store.checkFile(id)))
        ? serveThumbnail(id, signal, track)
        : picture(LOST_PICTURE);
    }
    if (["GET", "HEAD"].includes(request.method)) {
      const file = hostname === "play" ? files.get(key) : undefined;
      if (file) {
        // A missing picture would stop the player.
        return open(file, signal, track)
          .then((path) => serve(path, request))
          .catch(() => picture(LOST_PICTURE));
      }
    }
    return new Response(null, { status: 404 });
  };
  return { get, metadata, url, lazyUrl, handle };
}
export const visible = (item: MediaAsset) => ({ ...item, source: item.source._tag });
