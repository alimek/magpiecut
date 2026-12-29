import type { Cut } from "./cut.ts";
import type { ExportOptions } from "./desktop-api.ts";
import type { AssetId, MediaAsset } from "./media.ts";

type Size = { readonly width: number; readonly height: number };
type Resolution = ExportOptions["resolution"];

/** A film is planned with a short side of 1080. Twice that is 4K, whatever its shape. */
export const exportSize = ({ width, height }: Size, resolution: Resolution): Size => {
  const scale = resolution === "2160p" ? 2 : 1;
  return { width: width * scale, height: height * scale };
};

/** Lying or standing makes no difference: a phone held upright records the same 4K. */
const covers = (source: Size, target: Size) =>
  Math.max(source.width, source.height) >= Math.max(target.width, target.height) &&
  Math.min(source.width, source.height) >= Math.min(target.width, target.height);

/** 4K when footage of at least that size is on screen for more than half of the film. */
export function footageResolution(
  cut: Pick<Cut, "video">,
  assets: ReadonlyMap<AssetId, Pick<MediaAsset, "width" | "height">>,
  film: Size,
): Resolution {
  const target = exportSize(film, "2160p");
  let large = 0;
  let all = 0;
  for (const { assetId, durationFrames, livePart } of cut.video) {
    all += durationFrames;
    const asset = assets.get(assetId);
    // The size of a Live Photo is that of its photo. Its moving part is far below 4K.
    if (asset && livePart !== "video" && covers(asset, target)) {
      large += durationFrames;
    }
  }
  return large * 2 > all ? "2160p" : "1080p";
}
