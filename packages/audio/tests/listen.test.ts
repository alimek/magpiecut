import { describe, expect, it } from "@effect/vitest";
import type { Transcript } from "../src/helper.ts";
import { chooseTranscript } from "../src/listen.ts";

const candidate = (
  locale: string,
  scores: ReadonlyArray<number>,
  summary = "Hello",
): Transcript => ({
  type: "transcript",
  locale,
  words: scores.map((confidence, i) => ({
    confidence,
    startMs: i * 200,
    endMs: (i + 1) * 200,
    summary,
  })),
});

describe("choosing speech from local recognizers", () => {
  it("prefers greater mean confidence even when the other language produced more words", () => {
    const polish = candidate("pl_PL", [0.93, 0.97], "Cześć");
    const english = candidate("en_US", [0.4, 0.85, 0.82]);
    expect(chooseTranscript([english, polish])).toEqual(polish);
    expect(chooseTranscript([polish, english])).toEqual(polish);
  });

  it("leaves noise, punctuation and weak guesses out of the notes", () => {
    expect(
      chooseTranscript([
        candidate("en_US", [0.8, 0.2]),
        candidate("pl_PL", [0.95], ","),
        candidate("fr_FR", []),
      ]),
    ).toBeUndefined();
  });

  it("keeps the first preferred language on a tie", () => {
    expect(chooseTranscript([candidate("pl_PL", [0.9]), candidate("en_US", [0.9])])?.locale).toBe(
      "pl_PL",
    );
  });
});
