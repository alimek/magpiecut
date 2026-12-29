import type { Cut } from "./cut.ts";
import type { AssetId, FrameRate, MediaAsset } from "./media.ts";

export type CutProblem =
  | { readonly _tag: "EmptyFilm" }
  | { readonly _tag: "GapInVideo"; readonly atFrame: number }
  | { readonly _tag: "OverlappingVideo"; readonly atFrame: number }
  | { readonly _tag: "PastEndOfSource"; readonly assetId: AssetId; readonly overrunMs: number }
  | { readonly _tag: "UnknownAsset"; readonly assetId: AssetId };

export const framesToMs = (frames: number, { denominator, numerator }: FrameRate): number =>
  (frames * 1000 * denominator) / numerator;

export const msToFrames = (ms: number, { denominator, numerator }: FrameRate): number =>
  Math.round((ms * numerator) / (1000 * denominator));

/** A film ends with its last video clip, whatever the other tracks do. */
export const filmLengthFrames = ({ video }: Pick<Cut, "video">): number =>
  Math.max(0, ...video.map((clip) => clip.startFrame + clip.durationFrames));

/** What a new version needs besides the change itself. */
export type NewVersion = Pick<Cut, "createdAt" | "id" | "instruction" | "version"> & {
  readonly frameRate: FrameRate;
};

/**
 * Lists everything that would make a cut impossible to render. AI plans the cut, so nothing it
 * returns reaches the timeline before passing this check.
 */
export const findCutProblems = (
  cut: Pick<Cut, "video">,
  assets: ReadonlyMap<AssetId, MediaAsset>,
  frameRate: FrameRate,
): ReadonlyArray<CutProblem> => {
  if (cut.video.length === 0) {
    return [{ _tag: "EmptyFilm" }];
  }

  const problems: Array<CutProblem> = [];
  const oneFrameMs = framesToMs(1, frameRate);
  let expectedStart = 0;

  for (const clip of cut.video.toSorted((a, b) => a.startFrame - b.startFrame)) {
    if (clip.startFrame > expectedStart) {
      problems.push({ _tag: "GapInVideo", atFrame: expectedStart });
    } else if (clip.startFrame < expectedStart) {
      problems.push({ _tag: "OverlappingVideo", atFrame: clip.startFrame });
    }
    expectedStart = Math.max(expectedStart, clip.startFrame + clip.durationFrames);

    const asset = assets.get(clip.assetId);
    if (!asset) {
      problems.push({ _tag: "UnknownAsset", assetId: clip.assetId });
    } else if (
      asset.durationMs !== undefined &&
      !(asset.kind === "livePhoto" && clip.livePart === "photo")
    ) {
      const overrunMs =
        clip.sourceInMs + framesToMs(clip.durationFrames, frameRate) - asset.durationMs;
      // Rounding to whole frames may overshoot by less than one frame. That is not an error.
      if (overrunMs >= oneFrameMs) {
        problems.push({
          _tag: "PastEndOfSource",
          assetId: clip.assetId,
          overrunMs: Math.round(overrunMs),
        });
      }
    }
  }

  return problems;
};
