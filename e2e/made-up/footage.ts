import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { crc32, deflateSync } from "node:zlib";
import { ffprobePath } from "../../packages/render/src/index.ts";
import { picture, stillOf } from "./stills.ts";

const fps = 30;
const seconds = 6;
/** Drawn this small and enlarged by ffmpeg, so a clip takes a moment to make. */
const small = { height: 18, width: 32 };

const pngChunk = (type: string, content: Buffer) => {
  const body = Buffer.concat([Buffer.from(type), content]);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(content.length);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, checksum]);
};

/** A PNG, because that is what Remotion's ffmpeg can read. */
const drawFrame = (hue: number, frame: number) => {
  const header = Buffer.from([0, 0, 0, small.width, 0, 0, 0, small.height, 8, 2, 0, 0, 0]);
  const rows = Array.from({ length: small.height }, (_, y) => [
    0,
    ...Array.from({ length: small.width }, (__, x) => {
      const light = 0.35 + 0.3 * Math.sin((x + frame / 6) / 5) + 0.25 * (y / small.height);
      return [0, 2.1, 4.2].map((shift) =>
        Math.round(255 * Math.max(0, light * (0.5 + 0.5 * Math.cos(hue + shift)) + 0.1)),
      );
    }).flat(),
  ]);
  return Buffer.concat([
    Buffer.from("\u{89}PNG\r\n\u{1A}\n", "latin1"),
    pngChunk("IHDR", header),
    pngChunk("IDAT", deflateSync(Buffer.from(rows.flat()))),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
};

const encode = async (file: string, frames: ReadonlyArray<Buffer>, args: ReadonlyArray<string>) => {
  // Remotion's ffmpeg finds its libraries only from its own folder.
  const folder = dirname(ffprobePath());
  const input = ["-f", "image2pipe", "-c:v", "png", "-framerate", String(fps), "-i", "-"];
  const enlarge = ["-vf", `scale=${picture.width}:${picture.height}`];
  const ffmpeg = spawn(
    join(folder, "ffmpeg"),
    ["-v", "error", ...input, ...enlarge, ...args, file],
    {
      cwd: folder,
      env: { ...process.env, LD_LIBRARY_PATH: folder },
      stdio: ["pipe", "ignore", "inherit"],
    },
  );
  ffmpeg.stdin.end(Buffer.concat(frames));
  await once(ffmpeg, "close");
  if (ffmpeg.exitCode !== 0) {
    throw new Error(`ffmpeg could not write ${file}`);
  }
};

const still = ["-frames:v", "1", "-pix_fmt", "yuvj420p", "-q:v", "3"];
const video = ["-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p"];

/** Two silent videos and a photo of moving colours. */
export const writeFootage = async (folder: string): Promise<ReadonlyArray<string>> => {
  const files = [
    { hue: 0.4, name: "first-clip.mp4" },
    { hue: 2.5, name: "photo.jpg" },
    { hue: 4.2, name: "second-clip.mp4" },
  ];
  await mkdir(dirname(stillOf(join(folder, "any"))), { recursive: true });
  await Promise.all(
    files.flatMap(({ hue, name }) => {
      const file = join(folder, name);
      const first = drawFrame(hue, 0);
      return name.endsWith(".jpg")
        ? [encode(file, [first], still), encode(stillOf(file), [first], still)]
        : [
            encode(
              file,
              Array.from({ length: seconds * fps }, (_, frame) => drawFrame(hue, frame)),
              video,
            ),
            encode(stillOf(file), [first], still),
          ];
    }),
  );
  return files.map(({ name }) => join(folder, name));
};
