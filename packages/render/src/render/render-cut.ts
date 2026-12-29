import crypto from "node:crypto";
import fsp from "node:fs/promises";
import path from "node:path";
import { makeCancelSignal, renderMedia, selectComposition } from "@remotion/renderer";
import { Context, Effect, Layer } from "effect";
import { FILM_COMPOSITION_ID } from "../composition/constants.ts";
import { computeCutDurationFrames } from "../rules.ts";
import { InvalidCutError, MissingMediaError, RenderFailedError } from "../types.ts";
import type {
  FilmCompositionInput,
  MediaUrlMap,
  RenderCutRequest,
  RenderCutResult,
  RenderError,
  RenderProgress,
} from "../types.ts";
import { getCompositionServeUrl } from "./bundle.ts";
import { acquireMediaServer } from "./media-server.ts";
import { resolveGeneratedMediaPath } from "./paths.ts";

export type FilmRendererOptions = {
  /** Optional pre-built Remotion bundle URL/path (e.g. inside a packaged Electron app). */
  readonly serveUrl?: string;
};

export type FilmRendererShape = {
  readonly renderCut: (request: RenderCutRequest) => Effect.Effect<RenderCutResult, RenderError>;
};

export class FilmRenderer extends Context.Service<FilmRenderer, FilmRendererShape>()(
  "@magpiecut/render/FilmRenderer",
) {}

const verifyFileExists = (key: string, filePath: string): Effect.Effect<void, MissingMediaError> =>
  Effect.tryPromise({
    catch: () => new MissingMediaError({ key, path: filePath }),
    try: async () => {
      const stat = await fsp.stat(filePath);
      if (!stat.isFile()) {
        throw new Error("Not a file");
      }
    },
  });

const prepareMediaMap = (request: RenderCutRequest) =>
  Effect.gen(function* () {
    const mediaById = new Map(request.media.map((item) => [item.assetId, item]));
    const filesByToken = new Map<string, string>();
    const assetTokens = new Map<string, string>();
    const generatedTokens = new Map<string, string>();

    const registerFile = (filePath: string): string => {
      const ext = path.extname(filePath).toLowerCase();
      const token = `${crypto.randomUUID()}${ext}`;
      filesByToken.set(token, filePath);
      return token;
    };

    for (const clip of request.cut.video) {
      if (assetTokens.has(clip.assetId)) {
        continue;
      }
      const resolved = mediaById.get(clip.assetId);
      if (!resolved) {
        return yield* new MissingMediaError({ key: clip.assetId, path: "" });
      }
      yield* verifyFileExists(clip.assetId, resolved.path);
      assetTokens.set(clip.assetId, registerFile(resolved.path));
    }

    const generatedPaths = new Set<string>([
      ...request.cut.graphics.map((c) => c.path),
      ...request.cut.voice.map((c) => c.path),
      ...request.cut.music.map((c) => c.path),
    ]);

    for (const relativePath of generatedPaths) {
      const absolutePath = yield* resolveGeneratedMediaPath(request.projectDir, relativePath);
      yield* verifyFileExists(relativePath, absolutePath);
      generatedTokens.set(relativePath, registerFile(absolutePath));
    }

    return { assetTokens, filesByToken, generatedTokens };
  });

const buildMediaUrls = (
  baseUrl: string,
  assetTokens: ReadonlyMap<string, string>,
  generatedTokens: ReadonlyMap<string, string>,
): MediaUrlMap => {
  const assets: Record<string, string> = {};
  for (const [assetId, token] of assetTokens) {
    assets[assetId] = `${baseUrl}/${encodeURIComponent(token)}`;
  }

  const generated: Record<string, string> = {};
  for (const [relativePath, token] of generatedTokens) {
    generated[relativePath] = `${baseUrl}/${encodeURIComponent(token)}`;
  }

  return { assets, generated };
};

const validateRequest = (request: RenderCutRequest): Effect.Effect<number, InvalidCutError> =>
  Effect.suspend(() => {
    if (request.width <= 0 || request.height <= 0) {
      return Effect.fail(new InvalidCutError({ reason: "Output dimensions must be positive." }));
    }
    if (request.width % 2 !== 0 || request.height % 2 !== 0) {
      return Effect.fail(
        new InvalidCutError({ reason: "H.264 output dimensions must be even numbers." }),
      );
    }
    if (request.frameRate.numerator <= 0 || request.frameRate.denominator <= 0) {
      return Effect.fail(new InvalidCutError({ reason: "Frame rate must be positive." }));
    }

    const durationFrames = computeCutDurationFrames(request.cut);
    if (durationFrames <= 0) {
      return Effect.fail(new InvalidCutError({ reason: "Cut has no frames to render." }));
    }

    return Effect.succeed(durationFrames);
  });

export const makeFilmRenderer = (options: FilmRendererOptions = {}): FilmRendererShape => ({
  renderCut: (request) =>
    Effect.scoped(
      Effect.gen(function* () {
        const durationFrames = yield* validateRequest(request);
        const { assetTokens, filesByToken, generatedTokens } = yield* prepareMediaMap(request);

        request.onProgress?.({
          encodedFrames: 0,
          progress: 0,
          renderedFrames: 0,
          stage: "preparing",
          totalFrames: durationFrames,
        });

        const outputDir = path.dirname(path.resolve(request.outputPath));
        yield* Effect.tryPromise({
          catch: (cause) =>
            new RenderFailedError({
              cause,
              message: `Failed to create output directory: ${cause instanceof Error ? cause.message : String(cause)}`,
            }),
          try: () => fsp.mkdir(outputDir, { recursive: true }),
        });

        const baseName = path.basename(request.outputPath, path.extname(request.outputPath));
        const tempOutputPath = path.join(outputDir, `.${baseName}.${crypto.randomUUID()}.part.mp4`);

        // Track whether tempOutputPath was promoted to outputPath so the finalizer removes any partial file.
        const outputGuard = yield* Effect.acquireRelease(
          Effect.succeed({ promoted: false, tempPath: tempOutputPath }),
          (guard) =>
            guard.promoted
              ? Effect.void
              : Effect.promise(() =>
                  fsp.rm(guard.tempPath, { force: true }).catch(() => undefined),
                ),
        );

        const mediaServer = yield* acquireMediaServer(filesByToken);
        const serveUrl = yield* getCompositionServeUrl(options.serveUrl);

        const inputProps: FilmCompositionInput = {
          aspectRatio: request.aspectRatio,
          cut: request.cut,
          frameRate: request.frameRate,
          height: request.height,
          media: request.media,
          mediaUrls: buildMediaUrls(mediaServer.baseUrl, assetTokens, generatedTokens),
          width: request.width,
        };

        const composition = yield* Effect.tryPromise({
          catch: (cause) =>
            new RenderFailedError({
              cause,
              message: `Failed to select composition: ${cause instanceof Error ? cause.message : String(cause)}`,
            }),
          try: () =>
            selectComposition({
              id: FILM_COMPOSITION_ID,
              inputProps,
              serveUrl,
            }),
        });

        yield* Effect.callback<void, RenderFailedError>((resume) => {
          const { cancel, cancelSignal } = makeCancelSignal();
          let settled = false;

          const renderPromise = renderMedia({
            audioCodec: "aac",
            cancelSignal,
            codec: "h264",
            colorSpace: "bt709",
            composition,
            hardwareAcceleration: request.hardwareAcceleration ?? "if-possible",
            inputProps,
            onProgress: (p) => {
              const stage: RenderProgress["stage"] =
                p.stitchStage === "muxing"
                  ? "muxing"
                  : p.renderedDoneIn !== null
                    ? "encoding"
                    : "rendering";

              request.onProgress?.({
                encodedFrames: p.encodedFrames,
                progress: p.progress,
                renderedFrames: p.renderedFrames,
                stage,
                totalFrames: durationFrames,
              });
            },
            outputLocation: outputGuard.tempPath,
            overwrite: true,
            pixelFormat: "yuv420p",
            serveUrl,
          });

          void renderPromise.then(
            () => {
              if (!settled) {
                settled = true;
                resume(Effect.void);
              }
            },
            (error: unknown) => {
              if (!settled) {
                settled = true;
                resume(
                  Effect.fail(
                    new RenderFailedError({
                      cause: error,
                      message: `Render failed: ${error instanceof Error ? error.message : String(error)}`,
                    }),
                  ),
                );
              }
            },
          );

          // On fiber interruption: signal Remotion to abort and wait for its processes to exit
          // before the scope finalizer deletes tempOutputPath and closes the media server.
          return Effect.promise(async () => {
            settled = true;
            cancel();
            await renderPromise.catch(() => undefined);
          });
        });

        yield* Effect.tryPromise({
          catch: (cause) =>
            new RenderFailedError({
              cause,
              message: `Failed to finalize rendered MP4: ${cause instanceof Error ? cause.message : String(cause)}`,
            }),
          try: () => fsp.rename(outputGuard.tempPath, request.outputPath),
        });
        outputGuard.promoted = true;

        return {
          durationFrames,
          height: request.height,
          outputPath: request.outputPath,
          width: request.width,
        };
      }),
    ),
});

export const FilmRendererLive = (options: FilmRendererOptions = {}): Layer.Layer<FilmRenderer> =>
  Layer.succeed(FilmRenderer, makeFilmRenderer(options));

export const renderCut = (
  request: RenderCutRequest,
): Effect.Effect<RenderCutResult, RenderError, FilmRenderer> =>
  Effect.flatMap(FilmRenderer, (renderer) => renderer.renderCut(request));
