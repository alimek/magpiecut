import { filmFrameRate, findVoiceProblems, Tool, ToolRole, selectTool } from "@magpiecut/core";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import {
  setToolTemporaryRoot,
  describeFootage,
  discoverTools,
  toolOptions,
  toolFailureReason,
  needsDescription,
  addPictures,
  planCut,
  reviseCut,
} from "@magpiecut/ai";
import type { ToolInfo, PendingPictures, PlanOptions } from "@magpiecut/ai";
import type {
  Cut,
  AssetId,
  DescriptionQuality,
  MediaAsset,
  Project,
  Tools,
  ToolChoice,
  ToolBlock,
  ToolId,
} from "@magpiecut/core";
import type { MediaLibrary } from "@magpiecut/photos";
import { Effect, Stream, Schema } from "effect";
import type { Publish, Report } from "./jobs";
import { publicCut } from "./storage";
import type { Store, Preferences, Consent } from "./storage";

function model(info: ToolInfo, role: "describe" | "plan") {
  const cheap = role === "describe";
  if (info.id === "claude") {
    return cheap ? "haiku" : "opus";
  }
  const families =
    info.id === "codex"
      ? cheap
        ? [/-luna$/u, /-mini$/u, /-sol$/u]
        : [/-astra$/u]
      : cheap
        ? [/hydrogen-low$/u, /flash/u, /carbon-low$/u]
        : [/neon-high$/u, /neon/u];
  for (const family of families) {
    const found = info.models?.find((name) => family.test(name));
    if (found) {
      return found;
    }
  }
  return "default";
}
type Failure = { readonly tool: ToolId; readonly reason: ToolBlock };
export function assignments(
  installed: ReadonlyArray<ToolInfo>,
  preferences: Preferences = {},
  failures: ReadonlyMap<ToolRole, Failure> = new Map(),
): typeof Tools.Type {
  const jobs = ToolRole.literals.map((role) => {
    const preference = preferences[role] === undefined ? "automatic" : preferences[role];
    const failure = failures.get(role);
    const options = toolOptions(role, installed);
    // After a failure, automatic stays with the same tool. The user can try again, but nothing
    // goes to another service until they choose it.
    const wanted = preference === "automatic" && failure ? failure.tool : preference;
    return {
      role,
      preference,
      options,
      selected: selectTool(options, wanted),
      lastFailure: failure ?? null,
    };
  });
  const selected = (role: ToolRole) => jobs.find((job) => job.role === role)?.selected;
  const choose = (role: "describe" | "plan") => {
    const match = installed.find((item) => item.id === selected(role));
    return match && Schema.is(Tool)(match.id)
      ? { tool: match.id, model: model(match, role) }
      : null;
  };
  const pictures = selected("pictures");
  return {
    jobs,
    installed: installed.flatMap((info) =>
      Schema.is(Tool)(info.id) ? [{ ...info, id: info.id }] : [],
    ),
    describe: choose("describe"),
    plan: choose("plan"),
    pictures: Schema.is(Tool)(pictures) ? pictures : null,
  };
}
function consentFor(choices: Tools, role: ToolRole): Consent | undefined {
  if (role !== "describe" && role !== "plan" && role !== "pictures") {
    return undefined;
  }
  const tool = role === "pictures" ? choices.pictures : choices[role]?.tool;
  return tool ? { role, tool } : undefined;
}
export function hasConsent(preferences: Preferences, { role, tool }: Consent) {
  return preferences.consents?.some((entry) => entry.role === role && entry.tool === tool) ?? false;
}
const keyFor = (project: Project, cut: Cut) => JSON.stringify([project.id, cut.id]);
export function editing(
  store: Store,
  library: MediaLibrary["Service"],
  scratch: string,
  audioHelper: string,
  ask: (consent: Consent) => Effect.Effect<boolean, "StorageFailed">,
) {
  setToolTemporaryRoot(scratch);
  const failures = new Map<ToolRole, Failure>();
  let found: Effect.Success<ReturnType<typeof discoverTools>> | undefined;
  const discover = discoverTools(audioHelper).pipe(
    Effect.tap((tools) =>
      Effect.sync(() => {
        found = tools;
      }),
    ),
  );
  // Reading the remaining allowance takes seconds and a connection. Every return to the window
  // looks again, so a click or a job uses what that found.
  const known = Effect.suspend(() => (found ? Effect.succeed(found) : discover));
  const withChoices = Effect.fnUntraced(function* (search: typeof discover) {
    const tools = yield* search;
    const preferences = yield* store.preferences;
    const choices = assignments(
      tools.map((t) => t.info),
      preferences,
      failures,
    );
    return { tools, choices, preferences };
  });
  // A background notification is not consent. The current screens may not be listening.
  let shown: typeof Tools.Type | undefined;
  const refreshTools = withChoices(discover).pipe(Effect.map(({ choices }) => choices));
  const getTools = withChoices(known).pipe(
    Effect.map(({ choices }) => choices),
    Effect.tap((choices) =>
      Effect.sync(() => {
        shown = choices;
      }),
    ),
  );
  // Only a native confirmation can add an entry. Never accept a grant from the window.
  const approve = Effect.fnUntraced(function* (preferences: Preferences, consent: Consent) {
    if (hasConsent(preferences, consent)) {
      return true;
    }
    if (!(yield* ask(consent))) {
      return false;
    }
    yield* store.savePreferences({
      ...preferences,
      consents: [...(preferences.consents ?? []), consent],
    });
    return true;
  });
  const requestConsent = Effect.fnUntraced(function* (role: "describe" | "plan", tool: Tool) {
    const { choices, preferences } = yield* withChoices(known);
    if (shown?.[role]?.tool !== tool || choices[role]?.tool !== tool) {
      return yield* Effect.fail("ToolMissing" as const);
    }
    return yield* approve(preferences, { role, tool });
  });
  const chooseTool = Effect.fnUntraced(function* (role: ToolRole, id: ToolChoice) {
    const tools = yield* known;
    const installed = tools.map((t) => t.info);
    if (id && id !== "automatic") {
      if (selectTool(toolOptions(role, installed), id) !== id) {
        return yield* Effect.fail("InvalidRequest" as const);
      }
    }
    const current = yield* store.preferences;
    const next = { ...current, [role]: id };
    const pending = new Map(failures);
    pending.delete(role);
    const proposed = assignments(installed, next, pending);
    const consent = consentFor(proposed, role);
    if (consent && !hasConsent(current, consent)) {
      if (!(yield* approve(next, consent))) {
        shown = assignments(installed, current, failures);
        return shown;
      }
    } else {
      yield* store.savePreferences(next);
    }
    failures.delete(role);
    shown = proposed;
    return shown;
  });
  const select = Effect.fnUntraced(function* (role: "describe" | "plan") {
    const { tools, choices, preferences } = yield* withChoices(known);
    const assignment = choices[role];
    const tool = tools.find((item) => item.info.id === assignment?.tool);
    if (assignment && !hasConsent(preferences, { role, tool: assignment.tool })) {
      return yield* Effect.fail("ConsentRequired" as const);
    }
    if (!assignment || !tool || shown?.[role]?.tool !== assignment.tool) {
      return yield* Effect.fail("ToolMissing" as const);
    }
    const pictureTool =
      shown.pictures !== choices.pictures
        ? undefined
        : tools.find((item) => item.info.id === choices.pictures);
    return { tool, model: assignment.model, pictureTool };
  });
  const editor = Effect.fnUntraced(function* (expected: Tool) {
    const { tools, choices, preferences } = yield* withChoices(known);
    const tool = tools.find((item) => item.info.id === expected);
    if (!tool?.chat || shown?.plan?.tool !== expected || choices.plan?.tool !== expected) {
      return yield* Effect.fail("ToolMissing" as const);
    }
    if (!(yield* approve(preferences, { role: "chat", tool: expected }))) {
      return yield* Effect.fail("ConsentRequired" as const);
    }
    return { driver: tool.chat, model: choices.plan.model };
  });
  const remember =
    (role: ToolRole) => (error: { readonly tool: ToolId; readonly message: string }) =>
      Effect.sync(() => {
        failures.set(role, {
          tool: error.tool,
          reason: toolFailureReason(error.message) ?? "failed",
        });
      });
  const speech = Effect.gen(function* () {
    const tools = yield* discoverTools(audioHelper, "speech");
    const options = toolOptions(
      "speech",
      tools.map((tool) => tool.info),
    );
    const { speech: preference = "automatic" } = yield* store.preferences;
    const selected = selectTool(options, preference);
    const tool = tools.find((item) => item.info.id === selected);
    return { selected, sources: tool?.speech ? [tool.speech] : [] };
  });
  /** Read together with the frames we describe, so it needs no extra look at the video. */
  const frameRates = new Map<AssetId, number>();
  const loadFrames =
    (downloads: ReadonlySet<AssetId>) => (asset: MediaAsset, quality: "preview" | "high") => {
      const folder = join(scratch, randomUUID());
      const options = {
        maxPixels: quality === "high" ? 1600 : 640,
        allowDownload: downloads.has(asset.id),
      };
      const duration = asset.durationMs;
      if (asset.kind !== "video" || !duration) {
        return library.writePreview(asset, join(folder, "image.jpg"), options).pipe(
          Effect.tap(() => store.checkFile(asset.id)),
          Effect.map((frame) => [frame]),
        );
      }
      const count = Math.min(quality === "high" ? 12 : 6, Math.ceil(duration / 500));
      const times = Array.from({ length: count }, (_, i) =>
        Math.floor((duration * (i + 0.5)) / count),
      );
      return library.writeFrames(asset, times, folder, options).pipe(
        Effect.tap(() => store.checkFile(asset.id)),
        Effect.tap(([frame]) =>
          Effect.sync(() => {
            if (frame?.framesPerSecond) {
              frameRates.set(asset.id, frame.framesPerSecond);
            }
          }),
        ),
      );
    };
  const describe = Effect.fnUntraced(function* (
    assets: ReadonlyArray<MediaAsset>,
    quality: DescriptionQuality,
    language: "en" | "pl",
    report: Report,
    publish: Publish,
    downloads: ReadonlySet<AssetId>,
  ) {
    const { tool, model } = yield* select("describe");
    const existing = yield* store.descriptions(assets.map((asset) => asset.id));
    const total = assets.filter((asset) =>
      needsDescription(existing.get(asset.id), quality),
    ).length;
    let done = 0;
    report("describing", done, total);
    if (!total) {
      return;
    }
    yield* describeFootage(tool, {
      assets,
      existing,
      // Automatic retries may request larger local frames without iCloud consent.
      loadFrames: loadFrames(quality === "high" ? downloads : new Set()),
      ...(model !== "default" && { model }),
      quality,
      language,
    }).pipe(
      Stream.runForEach((described) =>
        Effect.gen(function* () {
          const framesPerSecond = frameRates.get(described.assetId);
          const description = { ...described, ...(framesPerSecond && { framesPerSecond }) };
          yield* store.saveDescription(description);
          publish({ _tag: "Described", description });
          report("describing", ++done, total);
        }),
      ),
      Effect.tap(() => Effect.sync(() => failures.delete("describe"))),
      Effect.tapErrorTag("ToolFailed", remember("describe")),
      Effect.tapErrorTag("ToolTimedOut", remember("describe")),
    );
  });
  // Only retry prompts from an accepted plan, never picture data supplied by the window.
  const pendingPictures = new Map<string, PendingPictures>();

  function pictureAttempt() {
    let skipped: { tool: Tool; reason: ToolBlock; pending: PendingPictures } | undefined;
    const onSkipped: NonNullable<PlanOptions["pictures"]>["onSkipped"] = (error, pending) => {
      if (Schema.is(Tool)(error.tool)) {
        const failure = {
          tool: error.tool,
          reason: toolFailureReason(error.message) ?? ("failed" as const),
        };
        failures.set("pictures", failure);
        skipped = { ...failure, pending };
      }
    };
    return {
      onSkipped,
      finish(project: Project, cut: Cut, added: boolean) {
        if (skipped) {
          const { pending, ...pictureSkipped } = skipped;
          pendingPictures.set(keyFor(project, cut), pending);
          return { pictureSkipped };
        }
        if (added) {
          failures.delete("pictures");
        }
        return {};
      },
    };
  }

  const retryPictures = Effect.fnUntraced(function* (
    project: Project,
    from: Cut,
    next: Cut,
    expected: Tool,
    report: Report,
    publish: Publish,
  ) {
    const requests = pendingPictures.get(keyFor(project, from));
    if (!requests) {
      return yield* Effect.fail("InvalidRequest" as const);
    }
    const { tools, choices, preferences } = yield* withChoices(known);
    const tool = tools.find((item) => item.info.id === expected);
    if (!tool || choices.pictures !== expected || shown?.pictures !== expected) {
      return yield* Effect.fail("ToolMissing" as const);
    }
    if (!hasConsent(preferences, { role: "pictures", tool: expected })) {
      return yield* Effect.fail("ConsentRequired" as const);
    }
    const attempt = pictureAttempt();
    report("planning", 0, 1);
    const result = yield* addPictures(next, requests, project.brief, {
      tool,
      folder: store.directory(project.id),
      onSkipped: attempt.onSkipped,
    });
    const added = result.graphics.length > from.graphics.length;
    const cut = added ? result : from;
    if (added) {
      yield* store.write({ ...project, cuts: [...project.cuts, cut] });
    }
    publish({
      _tag: "CutReady",
      cut: publicCut(cut),
      changes: [],
      voiceProblems: findVoiceProblems(cut, project.frameRate),
      ...attempt.finish(project, cut, added),
    });
    report("planning", 1, 1);
  });

  const plan = Effect.fnUntraced(function* (
    saved: Project,
    assets: ReadonlyArray<MediaAsset>,
    report: Report,
    publish: Publish,
    revision?: { version: number; instruction: string; tool: Tool },
  ) {
    report("planning", 0, 1);
    const { tool, model, pictureTool } = yield* select("plan");
    if (revision && revision.tool !== tool.info.id) {
      return yield* Effect.fail("ToolMissing" as const);
    }
    const descriptions = yield* store.descriptions(assets.map((asset) => asset.id));
    // Every cut counts in the film's frames, so the rate can't change after the first one.
    const project = saved.cuts.length
      ? saved
      : {
          ...saved,
          frameRate: filmFrameRate(
            [...descriptions.values()].flatMap((note) => note.framesPerSecond ?? []),
          ),
        };
    const attempt = pictureAttempt();
    const options = {
      ...project,
      assets,
      descriptions,
      ...(model !== "default" && { model }),
      ...(pictureTool && {
        pictures: {
          tool: pictureTool,
          // A plan without artwork never asks for permission to send a picture prompt.
          allowed: Effect.gen(function* () {
            const id = pictureTool.info.id;
            return (
              Schema.is(Tool)(id) &&
              (yield* approve(yield* store.preferences, { role: "pictures", tool: id }))
            );
          }).pipe(Effect.orElseSucceed(() => false)),
          folder: store.directory(project.id),
          onSkipped: attempt.onSkipped,
        },
      }),
    };
    const from = project.cuts.find((cut) => cut.version === revision?.version);
    if (revision && !from) {
      return yield* Effect.fail("CutMissing" as const);
    }
    const planning =
      revision && from
        ? reviseCut(tool, { ...options, from, instruction: revision.instruction })
        : planCut(tool, options).pipe(Effect.map((cut) => ({ cut, changes: [] })));
    const { cut, changes } = yield* planning.pipe(
      Effect.tap(() => Effect.sync(() => failures.delete("plan"))),
      Effect.tapErrorTag("ToolFailed", remember("plan")),
      Effect.tapErrorTag("ToolTimedOut", remember("plan")),
    );
    yield* store.write({ ...project, cuts: [...project.cuts, cut] });
    publish({
      _tag: "CutReady",
      cut: publicCut(cut),
      voiceProblems: findVoiceProblems(cut, project.frameRate),
      changes,
      ...(!revision && { frameRate: project.frameRate }),
      ...attempt.finish(project, cut, cut.graphics.length > (from?.graphics.length ?? 0)),
    });
    report("planning", 1, 1);
  });
  return {
    editor,
    requestConsent,
    retryPictures,
    chooseTool,
    getTools,
    refreshTools,
    describe,
    plan,
    speech,
  };
}
