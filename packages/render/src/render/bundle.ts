import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { Effect } from "effect";
import { RenderFailedError } from "../types.ts";

let cachedBundlePromise: Promise<string> | undefined;

const entryPointPath = () => fileURLToPath(new URL("../composition/entry.ts", import.meta.url));

/**
 * Bundles the Remotion composition once per process and reuses the bundle across renders.
 * Configures webpack `extensionAlias` so `.ts` / `.tsx` imports resolve cleanly.
 */
export const getCompositionServeUrl = (
  serveUrlOverride?: string,
): Effect.Effect<string, RenderFailedError> => {
  if (serveUrlOverride !== undefined) {
    return Effect.succeed(serveUrlOverride);
  }

  if (process.env["MAGPIECUT_PREBUNDLED"]) {
    return Effect.fail(new RenderFailedError({ message: "Missing packaged composition" }));
  }
  return Effect.tryPromise({
    catch: (cause) => {
      cachedBundlePromise = undefined;
      return new RenderFailedError({
        cause,
        message: `Failed to bundle composition: ${cause instanceof Error ? cause.message : String(cause)}`,
      });
    },
    try: () => {
      cachedBundlePromise ??= import("@remotion/bundler")
        .then(({ bundle }) =>
          bundle({
            enableCaching: true,
            entryPoint: entryPointPath(),
            webpackOverride: (config) => ({
              ...config,
              devtool: false,
              resolve: {
                ...config.resolve,
                extensionAlias: {
                  ...config.resolve?.extensionAlias,
                  ".js": [".ts", ".tsx", ".js"],
                  ".ts": [".ts", ".tsx", ".js"],
                  ".tsx": [".tsx", ".ts", ".js"],
                },
              },
            }),
          }),
        )
        .then(async (directory) => {
          // Remotion scans the entire entry for source map references, including
          // comments left by dependencies that ship without their maps.
          const entry = join(directory, "bundle.js");
          const script = await readFile(entry, "utf8");
          await writeFile(entry, script.replaceAll(/\/\/[#@] ?sourceMappingURL=\S+[ \t]*$/gmu, ""));
          return directory;
        });
      return cachedBundlePromise;
    },
  });
};
