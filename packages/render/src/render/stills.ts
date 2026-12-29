import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { Effect } from "effect";
import { StillConversionError } from "../types.ts";

const SRGB_PROFILE_PATH = "/System/Library/ColorSync/Profiles/sRGB Profile.icc";

/**
 * Converts a still image that Chromium cannot decode directly (such as HEIC/HEIF, TIFF, or camera
 * RAW) into a high-quality sRGB JPEG inside `outputDir`, preserving EXIF orientation and mapping
 * wide-gamut profiles (e.g. Display P3) to sRGB. Never writes next to the original file.
 */
export const convertStillForWeb = (
  inputPath: string,
  outputDir: string,
  assetId: string,
): Effect.Effect<string, StillConversionError> =>
  Effect.gen(function* () {
    const outputPath = path.join(outputDir, `${crypto.randomUUID()}.jpg`);
    const args = ["-s", "format", "jpeg", "-s", "formatOptions", "95"];

    if (fs.existsSync(SRGB_PROFILE_PATH)) {
      args.push("--matchTo", SRGB_PROFILE_PATH);
    }

    args.push(inputPath, "--out", outputPath);

    yield* Effect.callback<void, StillConversionError>((resume) => {
      let settled = false;
      const child = execFile(
        "sips",
        args,
        { maxBuffer: 4 * 1024 * 1024 },
        (err, _stdout, stderr) => {
          if (settled) {
            return;
          }
          settled = true;
          if (err) {
            const detail = stderr.trim() || err.message;
            resume(
              Effect.fail(
                new StillConversionError({
                  assetId,
                  cause: err,
                  message: `Failed to convert still "${assetId}": ${detail}`,
                  path: inputPath,
                }),
              ),
            );
            return;
          }
          resume(Effect.void);
        },
      );

      return Effect.sync(() => {
        settled = true;
        child.kill("SIGTERM");
      });
    });

    const valid = yield* Effect.tryPromise({
      catch: (cause) =>
        new StillConversionError({
          assetId,
          cause,
          message: `Converted still "${assetId}" was not written cleanly.`,
          path: inputPath,
        }),
      try: async () => {
        const stat = await fsp.stat(outputPath);
        return stat.isFile() && stat.size > 0;
      },
    });

    if (!valid) {
      yield* Effect.promise(() => fsp.rm(outputPath, { force: true }).catch(() => undefined));
      return yield* new StillConversionError({
        assetId,
        message: `Converted still "${assetId}" produced an empty file.`,
        path: inputPath,
      });
    }

    return outputPath;
  });
