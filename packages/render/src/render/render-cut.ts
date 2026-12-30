import crypto from "node:crypto";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { makeCancelSignal, renderMedia, selectComposition } from "@remotion/renderer";
import { Context, Effect, Layer } from "effect";
import { FILM_COMPOSITION_ID } from "../composition/constants.ts";
import { computeCutDurationFrames, isStillMedia, needsStillConversion } from "../rules.ts";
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
import { findSoundTracks } from "./sound-tracks.ts";
import { convertStillForWeb } from "./stills.ts";

export type FilmRendererOptions = {
  /** Optional pre-built Remotion bundle URL/path (e.g. inside a packaged Electron app). */
  readonly binariesDirectory?: string;
  readonly browserExecutable?: string;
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

const prepareMediaMap = (request: RenderCutRequest, stillTempDir: string) =>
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
      const servePath =
        isStillMedia(resolved) && needsStillConversion(resolved.path)
          ? yield* convertStillForWeb(resolved.path, stillTempDir, clip.assetId)
          : resolved.path;
      assetTokens.set(clip.assetId, registerFile(servePath));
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
        new InvalidCutError({ reason: "Video output dimensions must be even numbers." }),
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

        const stillTempDir = yield* Effect.acquireRelease(
          Effect.tryPromise({
            catch: (cause) =>
              new RenderFailedError({
                cause,
                message: `Failed to create temporary directory for still conversion: ${cause instanceof Error ? cause.message : String(cause)}`,
              }),
            try: () => fsp.mkdtemp(path.join(os.tmpdir(), "magpiecut-render-")),
          }),
          (dir) =>
            Effect.promise(() =>
              fsp.rm(dir, { force: true, recursive: true }).catch(() => undefined),
            ),
        );

        const { assetTokens, filesByToken, generatedTokens } = yield* prepareMediaMap(
          request,
          stillTempDir,
        );

        const soundTracks = yield* findSoundTracks(request, options.binariesDirectory ?? null);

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
          media: request.media.map((item) => ({ ...item, path: item.assetId })),
          mediaUrls: buildMediaUrls(mediaServer.baseUrl, assetTokens, generatedTokens),
          soundTracks,
          width: request.width,
        };

        const composition = yield* Effect.callback<
          Awaited<ReturnType<typeof selectComposition>>,
          RenderFailedError
        >((resume) => {
          const { cancel, cancelSignal } = makeCancelSignal();
          const selection = selectComposition({
            browserExecutable: options.browserExecutable ?? null,
            cancelSignal,
            logLevel: "error",
            id: FILM_COMPOSITION_ID,
            inputProps,
            serveUrl,
          });
          void selection.then(
            (value) => resume(Effect.succeed(value)),
            (error: unknown) =>
              resume(
                Effect.fail(
                  new RenderFailedError({ cause: error, message: "Failed to select composition" }),
                ),
              ),
          );
          return Effect.promise(async () => {
            cancel();
            await selection.catch(() => undefined);
          });
        });

        yield* Effect.callback<void, RenderFailedError>((resume) => {
          const { cancel, cancelSignal } = makeCancelSignal();
          let settled = false;

          const codec = request.codec ?? "h264";
          const renderPromise = renderMedia({
            browserExecutable: options.browserExecutable ?? null,
            binariesDirectory: options.binariesDirectory ?? null,
            logLevel: "error",
            audioCodec: "aac",
            cancelSignal,
            codec,
            colorSpace: "bt709",
            composition,
            ...(codec === "h265"
              ? {
                  ffmpegOverride: ({ args }) => {
                    if (args.includes("-tag:v") || args.length === 0) {
                      return args;
                    }
                    const outputArg = args.at(-1);
                    return outputArg === undefined
                      ? args
                      : [...args.slice(0, -1), "-tag:v", "hvc1", outputArg];
                  },
                }
              : null),
            // On Linux Remotion picks Nvidia's encoder without checking that there is an Nvidia card.
            hardwareAcceleration:
              request.hardwareAcceleration ??
              (process.platform === "darwin" ? "if-possible" : "disable"),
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
                const message = error instanceof Error ? error.message : String(error);
                // Remotion names the address it could not read, which is ours for that file. It
                // also does when a file only takes too long, and that says nothing about the file.
                const unread = message.includes("delayRender")
                  ? undefined
                  : [...assetTokens].find(([, token]) => message.includes(token));
                resume(
                  Effect.fail(
                    new RenderFailedError({
                      ...(unread && { assetId: unread[0] }),
                      cause: error,
                      message: `Render failed: ${message}`,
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
