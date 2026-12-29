export type Voice = {
  readonly id: string;
  /** BCP 47 language tag, such as `pl-PL`. */
  readonly language: string;
  readonly name: string;
  readonly quality: "enhanced" | "premium" | "standard";
};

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
              QUALITIES.indexOf(voice.quality),
              // Next to these, the Eloquence voices macOS lists as equally good sound like a robot.
              voice.id.startsWith("com.apple.voice.") ? 0 : 1,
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
