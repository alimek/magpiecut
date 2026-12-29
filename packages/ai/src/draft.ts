import { framesToMs } from "@magpiecut/core";
import type { Cut, CutId, CutProblem, MediaAsset, FrameRate } from "@magpiecut/core";
export type Footage = ReadonlyMap<string, MediaAsset>;

export type DraftContext = {
  readonly createdAt: string;
  readonly footage: Footage;
  readonly frameRate: FrameRate;
  readonly id: CutId;
  readonly instruction: string;
  /** The version this one is made from. Voice, music and pictures it already has are kept. */
  readonly previous?: Cut | undefined;
  readonly version: number;
  readonly voiceLanguage: string;
};
export const nextVersion = (cuts: ReadonlyArray<Cut>): number =>
  Math.max(0, ...cuts.map(({ version }) => version)) + 1;

const shot = (index: number) => `shot index ${index}`;
const seconds = (value: number) => `${Math.round(value * 10) / 10} s`;

export function explainCutProblems(
  problems: ReadonlyArray<CutProblem>,
  { video, fadeInFrames, fadeOutFrames }: Pick<Cut, "video" | "fadeInFrames" | "fadeOutFrames">,
  footage: Footage,
  frameRate: FrameRate,
): string {
  const indices = new Map(video.map((shot, index) => [shot.id, index]));

  const at = (frame: number) => seconds(framesToMs(frame, frameRate) / 1000);
  const explain = (problem: CutProblem): string => {
    const index = "id" in problem ? (indices.get(problem.id) ?? -1) : -1;
    switch (problem._tag) {
      case "MissingHandle":
        return `The transition needs ${problem.missingMs} ms more footage ${problem.side} ${shot(index)}. Shorten the transition or adjust the trim.`;
      case "TransitionOnFirstShot":
        return "The first shot cannot have an incoming transition. Use a film fade instead.";
      case "TransitionsOverlap": {
        const edges = [
          index === 0
            ? fadeInFrames && "opening fade"
            : video[index]?.transitionIn && `transition into ${shot(index)}`,
          index === video.length - 1
            ? fadeOutFrames && "closing fade"
            : video[index + 1]?.transitionIn && `transition into ${shot(index + 1)}`,
        ].filter(Boolean);
        return `The ${edges.join(" and ")} ${edges.length === 2 ? "overlap on" : "exceeds"} ${shot(index)} by ${Math.ceil(framesToMs(problem.excessFrames, frameRate))} ms. Shorten ${edges.length === 2 ? "one of them" : "it"}.`;
      }
      case "SoundFadesOverlap":
        return `Sound fades overlap by ${Math.ceil(framesToMs(problem.excessFrames, frameRate))} ms on ${shot(index)}. Shorten them.`;
      case "StillHasSound":
        return `The still at ${shot(index)} has no sound. Set sound to null.`;
      case "StillHasSpeed":
        return `The still at ${shot(index)} has no playback speed. Set speedPercent to null and trim its duration instead.`;
      case "EmptyFilm":
        return "The film has no shots.";
      case "GapInVideo":
        return `Nothing is on screen at ${at(problem.atFrame)}.`;
      case "OverlappingVideo":
        return `Two shots overlap at ${at(problem.atFrame)}.`;
      case "PastEndOfSource": {
        const [ref, source] = [...footage].find(([, asset]) => asset.id === problem.assetId) ?? [];
        return `A shot of ${ref} runs ${problem.overrunMs} ms past its end. startMs + durationMs × playback rate may be at most ${source?.durationMs}.`;
      }
      case "UnknownAsset":
        return "Use a reference from the available footage.";
    }
  };
  return problems.map(explain).join(" ");
}
