import type { Voice } from "@magpiecut/core";

export type VoiceChoice = {
  /** Nothing better than the voices every Mac has. The user can download one in System Settings. */
  readonly onlyBasic: boolean;
  /** Best first. Empty when no voice speaks the language. */
  readonly voices: ReadonlyArray<Voice>;
};

const QUALITIES = ["premium", "enhanced", "standard"];

/** The full form of a tag, so that `zh-TW` and `zh-Hant` count as one written language. */
const parse = (tag: string) => {
  try {
    const { language, region, script } = new Intl.Locale(tag).maximize();
    return { language, region, script };
  } catch {
    // The tag comes from a saved project, so it can be anything.
    return undefined;
  }
};

/** The voices that speak a language. One from the right region wins only among equally good ones. */
export const chooseVoices = (voices: ReadonlyArray<Voice>, language: string): VoiceChoice => {
  const wanted = parse(language);
  const fitting = voices.flatMap((voice) => {
    const spoken = parse(voice.language);
    return wanted && spoken?.language === wanted.language && spoken.script === wanted.script
      ? [
          {
            rank: [
              // The first voice is the one people get without choosing, so it must not cost them.
              voice.cost._tag === "PerUse" ? 1 : 0,
              QUALITIES.indexOf(voice.quality),
              // The Eloquence voices macOS lists as equally good sound like a robot.
              voice.source === "macos" && !voice.id.startsWith("com.apple.voice.") ? 1 : 0,
              spoken.region === wanted.region ? 0 : 1,
            ],
            voice,
          },
        ]
      : [];
  });
  return {
    onlyBasic: fitting.every(({ voice }) => voice.quality === "standard"),
    voices: fitting
      .toSorted(
        (a, b) =>
          a.rank.map((value, index) => value - (b.rank[index] ?? 0)).find((step) => step !== 0) ??
          a.voice.name.localeCompare(b.voice.name),
      )
      .map(({ voice }) => voice),
  };
};
