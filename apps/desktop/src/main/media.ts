import { randomUUID } from "node:crypto";
import { openAsBlob } from "node:fs";
import { stat } from "node:fs/promises";
import { extname, join } from "node:path";

import { AssetId } from "@magpiecut/core";
import type { MediaAsset } from "@magpiecut/core";
import type { MediaLibrary } from "@magpiecut/photos";
import { Effect, Exit, Semaphore } from "effect";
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

export function media(store: Store, library: MediaLibrary["Service"], scratch: string) {
  const files = new Map<string, string>();
  const url = (file: string) => {
    const key = randomUUID();
    files.set(key, file);
    return "magpie-media://play/" + key;
  };
  const get = Effect.fnUntraced(function* (ids: ReadonlyArray<AssetId>, refresh = false) {
    const unique = [...new Set(ids)];
    const missing = unique.filter((id) => refresh || !store.assets.has(id));
    if (missing.length) {
      const originals = yield* Effect.forEach(missing, store.original);
      const found = yield* library.getAssets(originals);
      for (const id of missing) {
        store.assets.delete(id);
      }
      found.forEach(store.register);
    }
    return unique.flatMap((id) => store.assets.get(id) ?? []);
  });
  const thumbnails = new Map<AssetId, string>();
  const slots = Semaphore.makeUnsafe(4);
  const pending = new Map<AssetId, Promise<string | undefined>>();
  const thumbnail = Effect.fnUntraced(function* (id: AssetId) {
    const cached = thumbnails.get(id);
    if (cached) {
      return cached;
    }
    const [asset] = yield* get([id]);
    if (!asset) {
      return yield* Effect.fail("MediaGone");
    }
    const file = join(scratch, randomUUID() + ".jpg");
    yield* library.writePreview(asset, file, { maxPixels: 640 });
    thumbnails.set(id, file);
    return file;
  });
  const handle = async (request: Request, signal: AbortSignal) => {
    const { hostname, pathname } = new URL(request.url);
    const key = pathname.slice(1);
    if (hostname === "placeholder" && key === "video") {
      return new Response(
        '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="100%" height="100%" fill="black"/></svg>',
        { headers: { "Content-Type": "image/svg+xml" } },
      );
    }
    if (["GET", "HEAD"].includes(request.method)) {
      let file = hostname === "play" ? files.get(key) : undefined;
      if (hostname === "thumbnail" && /^[a-f0-9]{64}$/u.test(key)) {
        const id = AssetId.make(key);
        const task =
          pending.get(id) ??
          Effect.runPromiseExit(thumbnail(id).pipe(Semaphore.withPermit(slots)), { signal })
            .then((result) => (Exit.isSuccess(result) ? result.value : undefined))
            .finally(() => pending.delete(id));
        pending.set(id, task);
        file = await task;
      }
      if (file) {
        return serve(file, request).catch(() => new Response(null, { status: 404 }));
      }
    }
    return new Response(null, { status: 404 });
  };
  return { get, url, handle };
}
export const visible = (item: MediaAsset) => ({ ...item, source: item.source._tag });
