import { Effect, Schema, Stream } from "effect";
import type { ChildProcessSpawner } from "effect/process";
import { ChildProcess } from "effect/process";
import type { PlatformError } from "effect/PlatformError";
import {
  HelperFailed,
  HelperMissing,
  MusicUnusable,
  NothingSpoken,
  VoiceFileUnusable,
  VoiceMissing,
  WriteFailed,
} from "./errors.ts";

const VoiceMessage = Schema.Struct({
  id: Schema.String,
  language: Schema.String,
  name: Schema.String,
  quality: Schema.Literals(["standard", "enhanced", "premium"]),
  type: Schema.Literal("voice"),
});

const AudioMessage = Schema.Struct({
  converted: Schema.Boolean,
  durationMs: Schema.Int.check(Schema.isGreaterThan(0)),
  type: Schema.Literal("audio"),
});

const CueMessage = Schema.Struct({
  type: Schema.Literal("cue"),
  summary: Schema.String,
  startMs: Schema.Int,
  endMs: Schema.Int,
});

const Transcript = Schema.Struct({
  type: Schema.Literal("transcript"),
  locale: Schema.String,
  words: Schema.Array(
    Schema.Struct({
      summary: Schema.String,
      startMs: Schema.Int,
      endMs: Schema.Int,
      confidence: Schema.Finite.check(Schema.isBetween({ minimum: 0, maximum: 1 })),
    }),
  ),
});
export type Transcript = typeof Transcript.Type;

const LevelsMessage = Schema.Struct({
  levels: Schema.Array(Schema.Int),
  type: Schema.Literal("levels"),
});

const ErrorMessage = Schema.Struct({
  code: Schema.Literals([
    "invalidArguments",
    "nothingSpoken",
    "tooLong",
    "unexpected",
    "unreadable",
    "voiceNotFound",
    "writeFailed",
  ]),
  message: Schema.String,
  type: Schema.Literal("error"),
});

/** One line of the helper's output. Mirrors `Output.swift`. */
const HelperMessage = Schema.fromJsonString(
  Schema.Union([VoiceMessage, AudioMessage, LevelsMessage, CueMessage, Transcript, ErrorMessage]),
);
type HelperMessage = typeof HelperMessage.Type;

const problemToError = ({ code, message }: typeof ErrorMessage.Type) => {
  switch (code) {
    case "nothingSpoken":
      return new NothingSpoken({ message });
    case "tooLong":
      return new VoiceFileUnusable({ message, reason: "tooLong" });
    case "unreadable":
      return new MusicUnusable({ message, reason: "unreadable" });
    case "voiceNotFound":
      return new VoiceMissing({ message });
    case "writeFailed":
      return new WriteFailed({ message });
    case "invalidArguments":
    case "unexpected":
      return new HelperFailed({ message });
  }
};

const processError = (error: PlatformError) =>
  error.reason._tag === "NotFound"
    ? new HelperMissing({ message: "magpie-audio is not installed where expected" })
    : new HelperFailed({ message: error.message });

/** Speaking takes a second or two. A voice that hangs must not block the film forever. */
const TIMEOUT = "3 minutes";

/** Runs the Swift helper to its end. Interrupting it stops the process. */
export const makeHelper =
  (spawner: ChildProcessSpawner.ChildProcessSpawner["Service"], helperPath: string) =>
  <Type extends "audio" | "levels" | "voice" | "cue" | "transcript">(
    type: Type,
    args: ReadonlyArray<string>,
    stdin?: string,
  ) =>
    Effect.gen(function* () {
      const handle = yield* spawner
        .spawn(
          ChildProcess.make(helperPath, args, {
            forceKillAfter: "2 seconds",
            stdin: stdin === undefined ? "ignore" : Stream.make(new TextEncoder().encode(stdin)),
          }),
        )
        .pipe(Effect.mapError(processError));
      const messages = yield* Stream.drainFork(handle.stdout, handle.stderr).pipe(
        Stream.mapError(processError),
        Stream.decodeText(),
        Stream.splitLines,
        Stream.mapEffect((line) =>
          Schema.decodeEffect(HelperMessage)(line).pipe(
            Effect.mapError(
              () => new HelperFailed({ message: "magpie-audio gave an unknown answer" }),
            ),
          ),
        ),
        Stream.mapEffect((message) =>
          message.type === "error" ? Effect.fail(problemToError(message)) : Effect.succeed(message),
        ),
        Stream.runCollect,
      );
      const status = yield* handle.exitStatus.pipe(Effect.mapError(processError));
      if (status._tag !== "Exited" || status.code !== 0) {
        return yield* new HelperFailed({ message: "magpie-audio stopped unexpectedly" });
      }
      return messages.filter(
        (message): message is Extract<HelperMessage, { type: Type }> => message.type === type,
      );
    }).pipe(
      Effect.scoped,
      Effect.timeoutOrElse({
        duration: TIMEOUT,
        orElse: () => Effect.fail(new HelperFailed({ message: "magpie-audio did not finish" })),
      }),
    );
