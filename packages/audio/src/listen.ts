import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import type { Moment } from "@magpiecut/core";
import { Effect } from "effect";
import { ChildProcessSpawner } from "effect/process";
import { makeHelper } from "./helper.ts";

/** A missing speech model, permission or helper must never take the pictures or other sounds away. */
export function listen(helperPath: string, file: string, language: string) {
  return Effect.gen(function* () {
    const run = makeHelper(yield* ChildProcessSpawner.ChildProcessSpawner, helperPath);
    const read = (kind: "sound" | "speech") =>
      run("cue", [
        kind === "speech" ? "words" : "sounds",
        "--path",
        file,
        "--language",
        language,
      ]).pipe(
        Effect.map((cues) =>
          cues
            .filter((cue) => cue.summary.length)
            .map(({ startMs, endMs, summary }): Moment => ({
              startMs,
              endMs,
              summary,
              kind,
              quality: "good",
            })),
        ),
        Effect.orElseSucceed(() => []),
      );
    const [words, sounds] = yield* Effect.all([read("speech"), read("sound")], { concurrency: 2 });
    return [...words, ...sounds];
  }).pipe(Effect.provide(nodeServices));
}
