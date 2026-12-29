import { randomUUID } from "node:crypto";
import { rm } from "node:fs/promises";
import { join } from "node:path";
import type { VideoPart } from "@magpiecut/ai";
import { listen } from "@magpiecut/audio";
import type { AssetDescription, AssetId, MediaAsset } from "@magpiecut/core";
import type { MediaLibrary } from "@magpiecut/photos";
import { Effect } from "effect";

export function descriptionFrames(
  library: MediaLibrary["Service"],
  scratch: string,
  audioHelper: string,
  downloads: ReadonlySet<AssetId>,
) {
  // Videos run concurrently. A silent opening must leave the language undecided.
  const locales = new Map<AssetId, string>();
  return Effect.fnUntraced(function* (
    asset: MediaAsset,
    quality: AssetDescription["inputQuality"],
    part?: VideoPart,
  ) {
    const folder = join(scratch, randomUUID());
    yield* Effect.addFinalizer(() =>
      Effect.promise(() => rm(folder, { force: true, recursive: true })),
    );
    const allowDownload = downloads.has(asset.id);
    if (!part) {
      const frame = yield* library.writePreview(asset, join(folder, "image.jpg"), {
        allowDownload,
        maxPixels: quality === "high" ? 1600 : 640,
      });
      return { frames: [frame] };
    }
    const { sound, audioLeadMs, ...sample } = yield* library.sampleVideo(asset, part, folder, {
      allowDownload,
      maxPixels: quality === "high" ? 480 : 320,
    });
    if (!sound) {
      return sample;
    }
    const { audio, locale } = yield* listen(audioHelper, sound, locales.get(asset.id));
    if (locale) {
      locales.set(asset.id, locale);
    }
    // Only the sheets need to survive the model request.
    yield* Effect.promise(() => rm(sound, { force: true }));
    return {
      ...sample,
      audio: audio.map((m) => ({
        ...m,
        startMs: m.startMs - audioLeadMs,
        endMs: m.endMs - audioLeadMs,
      })),
    };
  });
}
