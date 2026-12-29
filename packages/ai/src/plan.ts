import { randomUUID } from "node:crypto";
import { CutId, ClipId, msToFrames } from "@magpiecut/core";
import type {
  GraphicClip,
  AssetDescription,
  AssetId,
  Brief,
  Cut,
  FrameRate,
  MediaAsset,
} from "@magpiecut/core";
import { DateTime, Effect } from "effect";
import type { Schema } from "effect";
import {
  draftLimit,
  cutFromDraft,
  Draft,
  draftFromCut,
  findDraftProblems,
  nextVersion,
  RevisedDraft,
} from "./draft.ts";
import type { DraftContext, DraftProblem, Footage } from "./draft.ts";
import type { InvalidAnswer, ToolFailed, ToolTimedOut } from "./errors.ts";
import { CutNotPlanned } from "./errors.ts";
import { planCutPrompt } from "./prompts/plan-cut.ts";
import { reviseCutPrompt } from "./prompts/revise-cut.ts";
import { askTool } from "./tool.ts";
import type { AiTool } from "./tool.ts";

const MAX_ATTEMPTS = 3;
const TIMEOUT_MS = 10 * 60_000;

export type PlanOptions = {
  readonly assets: ReadonlyArray<MediaAsset>;
  readonly brief: Brief;
  /** Every version the film has so far, so the new one gets the next number. */
  readonly cuts: ReadonlyArray<Cut>;
  readonly descriptions: ReadonlyMap<AssetId, AssetDescription>;
  readonly frameRate: FrameRate;
  readonly model?: string;
  /** Only supplied by an active job. No footage or project paths are accepted from the plan. */
  readonly pictures?: {
    readonly tool: AiTool;
    readonly allowed?: Effect.Effect<boolean>;
    readonly folder: string;
    readonly onSkipped: (
      error: InvalidAnswer | ToolFailed | ToolTimedOut,
      pending: PendingPictures,
    ) => void;
  };
};

export type ReviseOptions = PlanOptions & {
  /** Any version, not only the latest. */
  readonly from: Cut;
  readonly instruction: string;
};

export type Revision = { readonly changes: ReadonlyArray<string>; readonly cut: Cut };

const selectFootage = ({ assets, descriptions }: PlanOptions, from?: Cut): Footage => {
  const used = new Set(from?.video.map(({ assetId }) => assetId));
  return new Map(
    assets
      .filter(({ id }) => descriptions.has(id) || used.has(id))
      .map((asset, index) => [`a${index + 1}`, asset]),
  );
};

const footageNotes = (footage: Footage, { descriptions }: PlanOptions) =>
  [...footage].map(([item, asset]) => {
    const description = descriptions.get(asset.id);
    return {
      item,
      kind: asset.kind,
      ...(asset.kind === "livePhoto" && { movingItem: item + "-video" }),
      ...(asset.durationMs !== undefined && { lengthMs: asset.durationMs }),
      width: asset.width,
      height: asset.height,
      shape: asset.width >= asset.height ? "landscape" : "portrait",
      ...(description && {
        framesPerSecond: description.framesPerSecond,
        details: description.details,
        subject: description.subject,
        readableText: description.readableText,
        moments: description.moments,
        summary: description.summary,
      }),
    };
  });

/**
 * Asks for a film and sends its problems back to be corrected. A film that can be rendered but
 * isn't quite right, such as one that is too short for lack of footage, is better than none.
 */
const askForCut = Effect.fnUntraced(function* <A extends Draft, I>(
  tool: AiTool,
  options: PlanOptions,
  request: {
    readonly answer: Schema.Codec<A, I>;
    readonly footage: Footage;
    readonly instruction: string;
    readonly lengthSeconds?: number;
    readonly previous?: Cut;
    readonly prompt: string;
  },
) {
  const { brief, cuts, frameRate, model } = options;
  const context: DraftContext = {
    createdAt: DateTime.formatIso(yield* DateTime.now),
    footage: request.footage,
    descriptions: options.descriptions,
    frameRate,
    id: CutId.make(yield* Effect.sync(() => randomUUID())),
    instruction: request.instruction,
    previous: request.previous,
    version: nextVersion(cuts),
    voiceLanguage: brief.voiceLanguage,
  };

  let best: { readonly cut: Cut; readonly draft: A; readonly problems: number } | undefined;
  let problems: ReadonlyArray<DraftProblem> = [];
  let correction = "";
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const answer = yield* askTool(tool, request.answer, {
      model,
      pictures: [],
      prompt:
        request.prompt +
        "\nFor shot.framing use null for automatic framing (fit readableText or more than 25% crop, otherwise fill around subject). Use fit to show the whole picture or fill for a deliberate crop. Preserve existing choices unless asked to change them. Avoid titles over readable text." +
        (options.pictures
          ? "\nOnly when the user explicitly asks for new artwork, set picture on up to three scenes. Give a short, self-contained visual description without personal or project details, startMs relative to the scene, durationMs and transparent (true for a cutout). Never include file names, commands or references. Otherwise use null."
          : "\nSet picture to null for every scene.") +
        "\nFor a Live Photo use item for its still (startMs 0), or movingItem as shot.item for its video." +
        correction,
      timeoutMs: TIMEOUT_MS,
    }).pipe(Effect.catchTag("InvalidAnswer", (error) => Effect.succeed(error)));

    if ("value" in answer) {
      const draft = answer.value;
      const limit = draftLimit(draft, frameRate);
      if (limit) {
        problems = [{ blocking: true, message: limit }];
        correction = "\n\nCorrect your previous answer. " + limit;
        continue;
      }
      const cut = cutFromDraft(draft, context);
      problems = findDraftProblems(draft, cut, request.footage, frameRate, request.lengthSeconds);
      if (problems.length === 0) {
        return { cut, draft };
      }
      if (
        !problems.some(({ blocking }) => blocking) &&
        (best === undefined || problems.length < best.problems)
      ) {
        best = { cut, draft, problems: problems.length };
      }
      correction = `\n\nYour previous answer:\n${JSON.stringify(draft)}`;
    } else {
      problems = [
        {
          blocking: true,
          message: `The answer had the wrong form. ${answer.message.slice(0, 500)}`,
        },
      ];
      correction = "";
    }
    correction += `\n\nYour previous answer had these problems. Correct them, keep the rest, and return the whole film again:\n${problems
      .map(({ message }) => `- ${message}`)
      .join("\n")}`;
  }
  if (best) {
    return best;
  }
  return yield* new CutNotPlanned({
    message: `The AI tool could not plan a film that works in ${MAX_ATTEMPTS} attempts.`,
    missingHandle: problems.some((problem) => problem.missingHandle),
    problems: problems.map(({ message }) => message),
  });
});

/** Bound a request to its scene and cap the number of generations in one job. */
export function requestedPictures(cut: Cut, draft: Draft, frameRate: FrameRate) {
  return draft.scenes
    .flatMap(({ picture }, index) => {
      const scene = cut.scenes[index];
      const label = picture?.description.trim();
      if (
        !picture ||
        !label ||
        label.length > 1000 ||
        !scene ||
        picture.startMs < 0 ||
        picture.durationMs <= 0
      ) {
        return [];
      }
      const offset = msToFrames(picture.startMs, frameRate);
      const durationFrames = Math.min(
        scene.durationFrames - offset,
        Math.max(1, msToFrames(picture.durationMs, frameRate)),
      );
      if (durationFrames <= 0) {
        return [];
      }
      return [
        {
          durationFrames,
          id: ClipId.make(`v${cut.version}-picture-${index + 1}`),
          label,
          startFrame: scene.startFrame + offset,
          transparent: picture.transparent,
        },
      ];
    })
    .slice(0, 3);
}

// Only the accepted plan can start generation. A failed overlay never costs the user the film.
const illustrate = Effect.fnUntraced(function* (cut: Cut, draft: Draft, options: PlanOptions) {
  const { pictures, brief, frameRate } = options;
  if (!pictures) {
    return cut;
  }
  return yield* addPictures(cut, requestedPictures(cut, draft, frameRate), brief, pictures);
});

export type PendingPictures = ReadonlyArray<ReturnType<typeof requestedPictures>[number]>;
export const addPictures = Effect.fnUntraced(function* (
  cut: Cut,
  requests: PendingPictures,
  brief: Brief,
  pictures: NonNullable<PlanOptions["pictures"]>,
) {
  const graphics: Array<GraphicClip> = [...cut.graphics];
  if (requests.length && pictures.allowed && !(yield* pictures.allowed)) {
    return cut;
  }
  for (const [index, { transparent, ...clip }] of requests.entries()) {
    const result = yield* pictures.tool
      .makePicture({
        folder: pictures.folder,
        aspectRatio: brief.aspectRatio,
        prompt: clip.label,
        transparent,
      })
      .pipe(Effect.result);
    if (result._tag === "Failure") {
      pictures.onSkipped(result.failure, requests.slice(index));
      break;
    }
    graphics.push({
      ...clip,
      path: result.success,
      ...(pictures.tool.info.use && { use: pictures.tool.info.use }),
    });
  }
  return { ...cut, graphics: graphics.toSorted((a, b) => a.startFrame - b.startFrame) };
});

const noFootage = new CutNotPlanned({
  message: "None of the footage has been described yet.",
  problems: [],
});

export const planCut = Effect.fnUntraced(function* (tool: AiTool, options: PlanOptions) {
  const footage = selectFootage(options);
  if (footage.size === 0) {
    return yield* noFootage;
  }
  const { brief, frameRate } = options;
  const { cut, draft } = yield* askForCut(tool, options, {
    answer: Draft,
    footage,
    instruction: brief.prompt,
    ...(brief.lengthSeconds === undefined ? null : { lengthSeconds: brief.lengthSeconds }),
    prompt: `${planCutPrompt.text}\n\nData:\n${JSON.stringify({ brief, frameRate, footage: footageNotes(footage, options) })}`,
  });
  return yield* illustrate(cut, draft, options);
});

/** Makes the next version from an existing one, which stays as it was. */
export const reviseCut = Effect.fnUntraced(function* (tool: AiTool, options: ReviseOptions) {
  const { brief, frameRate, from, instruction } = options;
  const footage = selectFootage(options, from);
  if (footage.size === 0) {
    return yield* noFootage;
  }
  const data = {
    brief,
    frameRate,
    currentCut: draftFromCut(from, footage, frameRate),
    footage: footageNotes(footage, options),
    instruction,
  };
  const { cut, draft } = yield* askForCut(tool, options, {
    answer: RevisedDraft,
    footage,
    instruction,
    previous: from,
    prompt: `${reviseCutPrompt.text}\n\nData:\n${JSON.stringify(data)}`,
  });
  return { changes: draft.changes, cut: yield* illustrate(cut, draft, options) } satisfies Revision;
});
