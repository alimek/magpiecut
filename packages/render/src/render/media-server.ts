import fs from "node:fs";
import fsp from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { Effect } from "effect";
import { RenderFailedError } from "../types.ts";

const MIME_TYPES: Readonly<Record<string, string>> = {
  ".aac": "audio/aac",
  ".flac": "audio/flac",
  ".heic": "image/heic",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".m4a": "audio/mp4",
  ".m4v": "video/mp4",
  ".mov": "video/quicktime",
  ".mp3": "audio/mpeg",
  ".mp4": "video/mp4",
  ".ogg": "audio/ogg",
  ".png": "image/png",
  ".wav": "audio/wav",
  ".webm": "video/webm",
  ".webp": "image/webp",
};

const contentTypeFor = (filePath: string): string => {
  const ext = path.extname(filePath).toLowerCase();
  return MIME_TYPES[ext] ?? "application/octet-stream";
};

const parseRange = (
  rangeHeader: string,
  size: number,
): { readonly end: number; readonly start: number } | undefined => {
  const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
  if (!match) {
    return undefined;
  }
  const startStr = match[1] ?? "";
  const endStr = match[2] ?? "";
  if (startStr === "" && endStr === "") {
    return undefined;
  }

  let start: number;
  let end: number;
  if (startStr === "") {
    const suffixLength = Number.parseInt(endStr, 10);
    if (!Number.isFinite(suffixLength) || suffixLength <= 0) {
      return undefined;
    }
    start = Math.max(0, size - suffixLength);
    end = size - 1;
  } else {
    start = Number.parseInt(startStr, 10);
    end = endStr === "" ? size - 1 : Math.min(size - 1, Number.parseInt(endStr, 10));
  }

  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    start < 0 ||
    start > end ||
    start >= size
  ) {
    return undefined;
  }

  return { end, start };
};

export type ScopedMediaServer = {
  readonly baseUrl: string;
};

/**
 * Starts a loopback-only HTTP server serving an explicit map of opaque tokens to local files.
 * Supports HTTP Range requests for video/audio seeking and always closes when its Effect scope ends.
 */
export const acquireMediaServer = (filesByToken: ReadonlyMap<string, string>) =>
  Effect.acquireRelease(
    Effect.tryPromise({
      catch: (cause) =>
        new RenderFailedError({
          cause,
          message: `Failed to start local media server: ${cause instanceof Error ? cause.message : String(cause)}`,
        }),
      try: () =>
        new Promise<{ readonly baseUrl: string; readonly server: http.Server }>(
          (resolve, reject) => {
            const server = http.createServer((req, res) => {
              const handle = async () => {
                if (req.method !== "GET" && req.method !== "HEAD") {
                  res.writeHead(405);
                  res.end();
                  return;
                }

                const url = new URL(req.url ?? "/", "http://127.0.0.1");
                const token = decodeURIComponent(url.pathname.replace(/^\/+/, ""));
                const filePath = filesByToken.get(token);
                if (!filePath) {
                  res.writeHead(404);
                  res.end();
                  return;
                }

                const stat = await fsp.stat(filePath);
                const contentType = contentTypeFor(filePath);
                const baseHeaders: http.OutgoingHttpHeaders = {
                  "Accept-Ranges": "bytes",
                  "Access-Control-Allow-Origin": "*",
                  "Cache-Control": "no-store",
                  "Content-Type": contentType,
                };

                const rangeHeader = req.headers.range;
                if (typeof rangeHeader === "string" && stat.size > 0) {
                  const range = parseRange(rangeHeader, stat.size);
                  if (!range) {
                    res.writeHead(416, {
                      ...baseHeaders,
                      "Content-Range": `bytes */${stat.size}`,
                    });
                    res.end();
                    return;
                  }

                  res.writeHead(206, {
                    ...baseHeaders,
                    "Content-Length": range.end - range.start + 1,
                    "Content-Range": `bytes ${range.start}-${range.end}/${stat.size}`,
                  });
                  if (req.method === "HEAD") {
                    res.end();
                    return;
                  }
                  const stream = fs.createReadStream(filePath, {
                    end: range.end,
                    start: range.start,
                  });
                  stream.on("error", () => {
                    res.destroy();
                  });
                  stream.pipe(res);
                  return;
                }

                res.writeHead(200, {
                  ...baseHeaders,
                  "Content-Length": stat.size,
                });
                if (req.method === "HEAD") {
                  res.end();
                  return;
                }
                const stream = fs.createReadStream(filePath);
                stream.on("error", () => {
                  res.destroy();
                });
                stream.pipe(res);
              };

              void handle().catch(() => {
                if (!res.headersSent) {
                  res.writeHead(500);
                }
                res.end();
              });
            });

            server.once("error", reject);
            server.listen(0, "127.0.0.1", () => {
              const address = server.address();
              if (!address || typeof address === "string") {
                reject(new Error("Media server started without a bound TCP address"));
                return;
              }
              resolve({
                baseUrl: `http://127.0.0.1:${address.port}`,
                server,
              });
            });
          },
        ),
    }),
    ({ server }) =>
      Effect.promise(
        () =>
          new Promise<void>((resolve) => {
            server.closeAllConnections();
            server.close(() => {
              resolve();
            });
          }),
      ),
  ).pipe(Effect.map(({ baseUrl }): ScopedMediaServer => ({ baseUrl })));
