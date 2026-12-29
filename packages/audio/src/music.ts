import { createHash } from "node:crypto";
import { constants, createReadStream } from "node:fs";
import { copyFile, rename, stat } from "node:fs/promises";
import { join, parse } from "node:path";
import { pipeline } from "node:stream/promises";
import { DEFAULT_MUSIC_GAIN_DB, placeMusic } from "@magpiecut/core";
import type { Cut, NewVersion, UseTerms } from "@magpiecut/core";
import { Effect } from "effect";
import { AudioProvider } from "./audio-provider.ts";
import { MusicUnusable } from "./errors.ts";
import { makeWorkFolder, writing } from "./project-folder.ts";

const MUSIC_FOLDER = "music";

/** For the window that picks the file. */
export const MUSIC_EXTENSIONS = ["mp3", "m4a", "wav", "aiff", "aif", "flac"] as const;
const accepted: ReadonlySet<string> = new Set(MUSIC_EXTENSIONS.map((ending) => `.${ending}`));

export type MusicOptions = {
  readonly cut: Cut;
  /** Absolute path of the file the user picked. It is only read. */
  readonly file: string;
  readonly title?: string;
  readonly use?: UseTerms;
  readonly gainDb?: number;
  readonly newVersion: NewVersion;
  readonly projectFolder: string;
};

/** The user's name for the file, without anything that could lead out of the folder. */
const safeName = (title: string) =>
  title
    .replaceAll(/[/\\:\p{Cc}]/gu, "-")
    .replace(/^\.+/, "")
    .slice(0, 60) || "music";

/** Copies a music file into the project folder and returns the version of the cut that plays it. */
export const addMusic = Effect.fn("addMusic")(function* ({
  cut,
  file,
  title = parse(file).name,
  use,
  gainDb = DEFAULT_MUSIC_GAIN_DB,
  newVersion,
  projectFolder,
}: MusicOptions) {
  const provider = yield* AudioProvider;
  const extension = parse(file).ext.toLowerCase();
  if (!accepted.has(extension)) {
    return yield* new MusicUnusable({
      message: `Music can be ${MUSIC_EXTENSIONS.join(", ")}.`,
      reason: "unsupportedType",
    });
  }
  const missing = new MusicUnusable({ message: "The file is gone.", reason: "missing" });
  const found = yield* Effect.tryPromise({ catch: () => missing, try: () => stat(file) });
  if (!found.isFile()) {
    return yield* missing;
  }

  const folder = join(projectFolder, MUSIC_FOLDER);
  return yield* Effect.scoped(
    Effect.gen(function* () {
      const workFolder = yield* makeWorkFolder(folder);
      const copy = join(workFolder, `copy${extension}`);
      const wavFile = join(workFolder, "converted.wav");
      yield* writing(() => copyFile(file, copy, constants.COPYFILE_FICLONE));
      const { converted, durationMs } = yield* provider.readMusic({ file: copy, wavFile });
      // The same name can belong to another song that an older version still plays.
      const hash = createHash("sha256");
      yield* writing(() => pipeline(createReadStream(copy), hash));
      const suffix = hash.digest("hex").slice(0, 8);
      const name = `${safeName(title)}-${suffix}${converted ? ".wav" : extension}`;
      const track = {
        ...(use && { use }),
        durationMs,
        gainDb,
        path: `${MUSIC_FOLDER}/${name}`,
        title,
      };
      const placed = yield* Effect.fromResult(placeMusic(cut, track, newVersion)).pipe(
        Effect.mapError(
          () =>
            new MusicUnusable({
              message: "The file is shorter than 3 seconds.",
              reason: "tooShort",
            }),
        ),
      );
      yield* writing(() => rename(converted ? wavFile : copy, join(folder, name)));
      return placed;
    }),
  );
});
