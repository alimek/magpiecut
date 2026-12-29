import { constants } from "node:fs";
import { access, lstat, mkdir, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { join, sep } from "node:path";
import { Effect, Schema as S } from "effect";
import { read, save } from "./storage";

const Choice = S.Struct({ version: S.Literal(1), folder: S.String });
const file = "export.json";

/** Only for showing. The page never sends a path back. */
export const shownPath = (path: string) => {
  const home = homedir();
  return path.startsWith(home + sep) ? "~" + path.slice(home.length) : path;
};

const problemOf = (error: unknown) => {
  const code = error instanceof Error && "code" in error ? error.code : undefined;
  if (code === "ENOENT" || code === "ENOTDIR") {
    return "ExportFolderGone" as const;
  }
  return code === "EACCES" || code === "EPERM" || code === "EROFS"
    ? ("ExportFolderReadOnly" as const)
    : ("WriteFailed" as const);
};
const attempt = <A>(run: () => Promise<A>) => Effect.tryPromise({ try: run, catch: problemOf });

/** Where films are saved: a folder the user chose, or ours in Movies. */
export function exportFolder(home: string, movies: string) {
  const ours = join(movies, "MagpieCut");
  const current = read(join(home, file), Choice).pipe(
    Effect.map((choice) => choice?.folder ?? ours),
    // The dialog shows the folder, so going back to ours surprises nobody.
    Effect.catch((error) =>
      error === "StorageFailed" ? Effect.fail(error) : Effect.succeed(ours),
    ),
  );
  /** Ours is made when a film needs it. A chosen one that is missing may be on a disk that is away. */
  const check = (folder: string) =>
    attempt(async () => {
      if (!(await stat(folder)).isDirectory()) {
        throw Object.assign(new Error("Not a folder"), { code: "ENOTDIR" });
      }
      await access(folder, constants.W_OK | constants.X_OK);
    }).pipe(
      Effect.catch((error) =>
        folder === ours && error === "ExportFolderGone" ? Effect.void : Effect.fail(error),
      ),
    );
  return {
    current,
    check,
    choose: (folder: string) => save(home, file, Choice.make({ version: 1, folder })),
    /** The folder for one film, made if needed. */
    open: (folder: string, filmName: string) =>
      Effect.gen(function* () {
        yield* check(folder);
        const destination = join(folder, filmName);
        yield* attempt(async () => {
          await mkdir(destination, { recursive: true });
          if (!(await lstat(destination)).isDirectory()) {
            throw new Error("Invalid destination");
          }
        });
        return destination;
      }),
  };
}
export type ExportFolder = ReturnType<typeof exportFolder>;
