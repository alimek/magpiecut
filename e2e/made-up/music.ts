import { execFileSync } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { ffprobePath } from "../../packages/render/src/index.ts";

// Four seconds of silence. Hold the reply while the user changes the film.
export async function musicServer() {
  const folder = dirname(ffprobePath());
  const data = execFileSync(
    join(folder, "ffmpeg"),
    [
      "-v",
      "error",
      "-f",
      "s16le",
      "-ar",
      "48000",
      "-ac",
      "1",
      "-i",
      "pipe:0",
      "-c:a",
      "libmp3lame",
      "-f",
      "mp3",
      "pipe:1",
    ],
    {
      cwd: folder,
      env: { ...process.env, LD_LIBRARY_PATH: folder },
      input: Buffer.alloc(4 * 48_000 * 2),
    },
  ).toString("base64");
  const ready = Promise.withResolvers<void>();
  let requests = 0;
  let soundRequests = 0;
  let sound = Promise.withResolvers<void>();
  const server = createServer((request, response) => {
    request.resume();
    response.setHeader("Content-Type", "application/json");
    if (request.method === "GET" && request.url?.startsWith("/v1beta/models")) {
      response.end(JSON.stringify({ models: [] }));
    } else if (request.method === "POST" && request.url === "/v1beta/interactions") {
      requests++;
      void ready.promise.then(() => {
        response.end(
          JSON.stringify({ steps: [{ type: "model_output", content: [{ type: "audio", data }] }] }),
        );
      });
    } else if (request.method === "POST" && request.url === "/sound") {
      soundRequests++;
      void sound.promise.then(() => {
        response.end(
          JSON.stringify({
            isError: true,
            content: [{ type: "text", text: "Usage limit reached" }],
          }),
        );
      });
    } else {
      response.writeHead(404).end();
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("Missing test port");
  }
  return {
    port: String(address.port),
    requests: () => requests,
    soundRequests: () => soundRequests,
    reachLimit: () => {
      sound.resolve();
      sound = Promise.withResolvers<void>();
    },
    finish: ready.resolve,
    close: () => {
      server.close();
      server.closeAllConnections();
    },
  };
}
