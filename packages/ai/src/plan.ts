import { randomUUID } from "node:crypto";
import { CutId } from "@magpiecut/core";
import type { AssetDescription, AssetId, Brief, Cut, FrameRate, MediaAsset } from "@magpiecut/core";
import { DateTime, Effect } from "effect";
import type { Schema } from "effect";
import {
  cutFromDraft,
  Draft,
  draftFromCut,
  findDraftProblems,
  nextVersion,
  RevisedDraft,
} from "./draft.ts";
import type { DraftContext, DraftProblem, Footage } from "./draft.ts";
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
      ...(asset.capturedAt !== undefined && { capturedAt: asset.capturedAt }),
      favorite: asset.isFavorite,
      width: asset.width,
      height: asset.height,
      shape: asset.width >= asset.height ? "landscape" : "portrait",
      ...(description && {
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
        "\nFor a Live Photo use item for its still (startMs 0), or movingItem as shot.item for its video." +
        correction,
      timeoutMs: TIMEOUT_MS,
    }).pipe(Effect.catchTag("InvalidAnswer", (error) => Effect.succeed(error)));

    if ("value" in answer) {
      const draft = answer.value;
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
      problems = [{ blocking: true, message: `The answer had the wrong form. ${answer.message}` }];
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
    problems: problems.map(({ message }) => message),
  });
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
  const { brief } = options;
  const { cut } = yield* askForCut(tool, options, {
    answer: Draft,
    footage,
    instruction: brief.prompt,
    lengthSeconds: brief.lengthSeconds,
    prompt: `${planCutPrompt.text}\n\nData:\n${JSON.stringify({ brief, footage: footageNotes(footage, options) })}`,
  });
  return cut;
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
  return { changes: draft.changes, cut } satisfies Revision;
});
