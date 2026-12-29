import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import type { Moment } from "@magpiecut/core";
import { Effect } from "effect";
import { ChildProcessSpawner } from "effect/process";
import { makeHelper } from "./helper.ts";
import type { Transcript } from "./helper.ts";

/** Compare mean word confidence, so a language doesn't win just by producing more words.
 * A recognizer can return only punctuation for an unfamiliar language. */
export function chooseTranscript(candidates: ReadonlyArray<Transcript>) {
  let best: Transcript | undefined;
  let highest = 0;
  for (const candidate of candidates) {
    const words = candidate.words.filter(
      (w) => w.endMs > w.startMs && /[\p{L}\p{N}]/u.test(w.summary),
    );
    if (!words.length) {
      continue;
    }
    const confidence = words.reduce((sum, w) => sum + w.confidence, 0) / words.length;
    if (confidence >= 0.6 && confidence > highest) {
      best = { ...candidate, words };
      highest = confidence;
    }
  }
  return best;
}

const moments = (
  cues: ReadonlyArray<Pick<Moment, "startMs" | "endMs" | "summary">>,
  kind: "sound" | "speech",
) =>
  cues.map(({ startMs, endMs, summary }): Moment => ({
    startMs,
    endMs,
    summary,
    kind,
    quality: "good",
  }));

/** Missing permission or a missing speech model must not disable sound classification. */
export function listen(helperPath: string, file: string, locale?: string) {
  return Effect.gen(function* () {
    const run = makeHelper(yield* ChildProcessSpawner.ChildProcessSpawner, helperPath);
    const [transcripts, sounds] = yield* Effect.all(
      [
        run("transcript", ["words", "--path", file, "--language", locale ?? "auto"]).pipe(
          Effect.orElseSucceed(() => []),
        ),
        run("cue", ["sounds", "--path", file]).pipe(Effect.orElseSucceed(() => [])),
      ],
      { concurrency: 2 },
    );
    const speech = chooseTranscript(transcripts);
    return {
      locale: speech?.locale,
      audio: [...moments(speech?.words ?? [], "speech"), ...moments(sounds, "sound")],
    };
  }).pipe(Effect.provide(nodeServices));
}
