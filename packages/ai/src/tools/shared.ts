import { randomUUID } from "node:crypto";
import { copyFile, mkdtemp, open, readdir, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect, Option, Schema } from "effect";
import { InvalidAnswer, ToolFailed } from "../errors.ts";
import type { ToolId } from "../errors.ts";
import type { ProcessResult } from "../process.ts";
import type { PictureRequest } from "../tool.ts";

export type PictureType = "jpeg" | "png" | "webp";

const tryFile = <A>(tool: ToolId, run: () => Promise<A>) =>
  Effect.tryPromise({
    catch: (error) => new ToolFailed({ message: String(error), tool }),
    try: run,
  });

const pictureType = async (path: string): Promise<PictureType | undefined> => {
  const file = await open(path);
  try {
    const { buffer } = await file.read(Buffer.alloc(12), 0, 12, 0);
    const text = buffer.toString("latin1");
    if (text.startsWith("\u{FF}\u{D8}\u{FF}")) {
      return "jpeg";
    }
    if (text.startsWith("\u{89}PNG")) {
      return "png";
    }
    return text.startsWith("RIFF") && text.endsWith("WEBP") ? "webp" : undefined;
  } finally {
    await file.close();
  }
};

/** An empty folder for one run of a tool, removed afterwards. */
export const temporaryFolder = (tool: ToolId) =>
  Effect.acquireRelease(
    tryFile(tool, async () => realpath(await mkdtemp(join(tmpdir(), "magpiecut-ai-")))),
    (folder) => Effect.promise(() => rm(folder, { force: true, recursive: true })),
  );

/** Copies pictures under neutral names, so a tool never sees what the user's files are called. */
export const copyPictures = (tool: ToolId, pictures: ReadonlyArray<string>, folder: string) =>
  Effect.forEach(pictures, (source, index) =>
    tryFile(tool, async () => {
      const type = await pictureType(source);
      if (!type) {
        throw new Error("Only JPEG, PNG and WebP pictures can be sent to an AI tool.");
      }
      const path = join(folder, `picture-${index + 1}.${type === "jpeg" ? "jpg" : type}`);
      await copyFile(source, path);
      return { path, type };
    }),
  );

/** Tools save pictures in a folder of their own, named after the conversation. */
export const collectPicture = Effect.fnUntraced(function* (
  tool: ToolId,
  source: string,
  target: string,
) {
  const names = yield* Effect.promise(() => readdir(source).catch(() => []));
  for (const name of names) {
    const path = join(source, name);
    const type = yield* Effect.promise(() => pictureType(path).catch(() => undefined));
    if (type) {
      const filename = `picture-${randomUUID()}.${type === "jpeg" ? "jpg" : type}`;
      yield* tryFile(tool, () => copyFile(path, join(target, filename)));
      return filename;
    }
  }
  return yield* new InvalidAnswer({ message: "The tool did not make a picture.", tool });
});

export const picturePrompt = ({ aspectRatio, prompt }: PictureRequest): string =>
  `Make exactly one picture with your image generation tool, then stop.
It will be used in a film. Aspect ratio: ${aspectRatio}. Leave out text, letters, logos and watermarks unless the description asks for them.

Description: ${prompt}`;

/** Reads the lines of a JSON event stream that match, and skips every other kind of event. */
export const decodeLines = <A, I>(schema: Schema.Codec<A, I>, output: string): ReadonlyArray<A> => {
  const decode = Schema.decodeUnknownOption(Schema.fromJsonString(schema));
  return output.split("\n").flatMap((line) => Option.toArray(decode(line)));
};

export const parseJson = (tool: ToolId, text: string) =>
  Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.Unknown))(text).pipe(
    Effect.mapError((error) => new InvalidAnswer({ message: error.message, tool })),
  );

export const failure = (tool: ToolId, { exitCode, stderr }: ProcessResult, reason?: string) =>
  new ToolFailed({
    message: reason || stderr.trim().slice(-2000) || `The tool stopped with exit code ${exitCode}.`,
    tool,
  });
