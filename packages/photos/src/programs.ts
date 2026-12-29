import { dirname } from "node:path";
import { Effect, Option, Schema, Stream } from "effect";
import type { ChildProcessSpawner } from "effect/process";
import { ChildProcess } from "effect/process";
import type { PlatformError } from "effect/PlatformError";
import { breaksOffBefore, PacketOutput, ProbeOutput, videoFacts } from "./disk-file.ts";
import {
  DownloadFailed,
  HelperFailed,
  HelperMissing,
  MediaGone,
  MediaUnreadable,
  NoPhotosAccess,
  NotOnThisMac,
  WriteFailed,
} from "./errors.ts";
import type { MediaLibraryError } from "./errors.ts";
import { HelperMessage } from "./helper-messages.ts";
import type { HelperProblem } from "./helper-messages.ts";

const problemToError = ({ code, message }: HelperProblem): MediaLibraryError => {
  switch (code) {
    case "accessDenied":
      return new NoPhotosAccess({ message });
    case "albumNotFound":
    case "assetNotFound":
      return new MediaGone({ message });
    case "downloadFailed":
      return new DownloadFailed({ message });
    case "notOnThisMac":
      return new NotOnThisMac({ message });
    case "unreadable":
      return new MediaUnreadable({ message });
    case "writeFailed":
      return new WriteFailed({ message });
    case "invalidArguments":
    case "unexpected":
      return new HelperFailed({ message });
  }
};

const processError =
  (helper: HelperMissing["helper"]) =>
  (error: PlatformError): HelperFailed | HelperMissing =>
    error.reason._tag === "NotFound"
      ? new HelperMissing({ helper, message: `${helper} is not installed where expected` })
      : new HelperFailed({ message: error.message });

const command = (path: string, args: ReadonlyArray<string>, cwd?: string) =>
  ChildProcess.make(path, args, { cwd, forceKillAfter: "2 seconds", stdin: "ignore" });

type Spawner = ChildProcessSpawner.ChildProcessSpawner["Service"];

/**
 * Runs the Swift helper and passes on its answers as they come. Stopping the stream stops the
 * process.
 */
export const makePhotosHelper = (spawner: Spawner, helperPath: string) => {
  const toError = processError("magpie-photos");

  return (args: ReadonlyArray<string>): Stream.Stream<HelperMessage, MediaLibraryError> =>
    Stream.unwrap(
      Effect.gen(function* () {
        const handle = yield* spawner
          .spawn(command(helperPath, args))
          .pipe(Effect.mapError(toError));

        const messages = Stream.drainFork(handle.stdout, handle.stderr).pipe(
          Stream.mapError(toError),
          Stream.decodeText(),
          Stream.splitLines,
          Stream.mapEffect((line) =>
            Schema.decodeEffect(HelperMessage)(line).pipe(
              Effect.mapError(
                () => new HelperFailed({ message: "magpie-photos gave an unknown answer" }),
              ),
            ),
          ),
          Stream.mapEffect((message) =>
            message.type === "error"
              ? Effect.fail(problemToError(message))
              : Effect.succeed(message),
          ),
        );
        // A crash, or macOS ending a process it does not trust, leaves no error message.
        const checkExit = handle.exitStatus.pipe(
          Effect.mapError(toError),
          Effect.flatMap((status) =>
            status._tag === "Exited" && status.code === 0
              ? Effect.void
              : Effect.fail(new HelperFailed({ message: "magpie-photos stopped unexpectedly" })),
          ),
        );
        return Stream.concat(messages, Stream.drain(Stream.fromEffect(checkExit)));
      }),
    );
};

/** Asks ffprobe about a file. Says what went wrong when it is not a video we can use. */
export const makeVideoProbe = (spawner: Spawner, ffprobePath: string) =>
  Effect.fnUntraced(function* (path: string) {
    const args = (detail: "error" | "quiet") => [
      "-v",
      detail,
      "-of",
      "json",
      "-show_format",
      "-show_streams",
      // Playlists and similar formats could make ffprobe open other files or the network.
      "-protocol_whitelist",
      "file",
      "-format_whitelist",
      "mov,matroska,avi,mpegts,mpeg",
      "-i",
      `file:${path}`,
    ];
    const run = (detail: "error" | "quiet") =>
      command(ffprobePath, args(detail), dirname(ffprobePath));
    const output = yield* spawner
      .string(run("quiet"))
      .pipe(Effect.mapError(processError("ffprobe")));
    const decoded = yield* Schema.decodeEffect(ProbeOutput)(output).pipe(Effect.option);
    const facts = Option.getOrUndefined(decoded.pipe(Option.map(videoFacts)));
    if (facts !== undefined) {
      return { facts };
    }
    // Without a word means macOS ended it, so how it ended matters as much as what it said.
    const problem = yield* Effect.gen(function* () {
      const handle = yield* spawner.spawn(run("error"));
      const said = yield* handle.all.pipe(Stream.decodeText(), Stream.mkString);
      return `${JSON.stringify(yield* handle.exitStatus)} ${said}`;
    }).pipe(
      Effect.scoped,
      Effect.orElseSucceed(() => "no answer"),
    );
    return { problem: problem.slice(0, 2000) };
  });

/**
 * Whether a video ends before a position it should reach. Reads only the last second before it.
 * Says no about other formats than MP4 and MOV: those give the length of what is really there.
 */
export const makeCutShortCheck = (spawner: Spawner, ffprobePath: string) =>
  Effect.fnUntraced(function* (path: string, untilMs: number) {
    const until = untilMs / 1000;
    const args = [
      "-v",
      "quiet",
      "-of",
      "json",
      "-select_streams",
      "V:0",
      "-read_intervals",
      `${Math.max(0, until - 1)}%${until}`,
      "-show_entries",
      "packet=pts_time,duration_time",
      "-protocol_whitelist",
      "file",
      "-format_whitelist",
      "mov",
      "-i",
      `file:${path}`,
    ];
    const output = yield* spawner
      .string(command(ffprobePath, args, dirname(ffprobePath)))
      .pipe(Effect.mapError(processError("ffprobe")));
    const decoded = yield* Schema.decodeEffect(PacketOutput)(output).pipe(Effect.option);
    return Option.isSome(decoded) && breaksOffBefore(untilMs, decoded.value);
  });
