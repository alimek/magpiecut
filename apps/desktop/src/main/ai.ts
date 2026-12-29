import {
  modelAddress,
  filmFrameRate,
  findVoiceProblems,
  Tool,
  ToolRole,
  selectTool,
} from "@magpiecut/core";
import { serverOption } from "./models";
import type { modelServers } from "./models";
import { descriptionFrames } from "./description-frames";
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
import { Effect, Stream, Schema, Semaphore } from "effect";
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
    // A CLI can still report loggedIn after its OAuth session expires.
    const options = [...toolOptions(role, installed), ...serverOption(role, preferences.own)].map(
      (option) =>
        failure?.tool === option.id && failure.reason === "signedOut"
          ? { ...option, account: "signedOut" as const, blocked: "signedOut" as const }
          : option,
    );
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
    if (!match || !Schema.is(Tool)(match.id)) {
      return null;
    }
    const picked = role === "describe" ? preferences.describeModel : preferences.planModel;
    const models = jobs
      .find((j) => j.role === role)
      ?.options.find((o) => o.id === match.id)?.models;
    const chosen =
      picked?.tool === match.id && models?.includes(picked.model) ? picked.model : undefined;
    const name = chosen ?? (match.id === "own" ? models?.[0] : model(match, role));
    return name ? { tool: match.id, model: name } : null;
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
function destination(preferences: Preferences) {
  return preferences.own && modelAddress(preferences.own.server.address);
}
export function hasConsent(preferences: Preferences, { role, tool }: Consent) {
  const endpoint = destination(preferences);
  if (tool === "own" && endpoint?.local) {
    return true;
  }
  return (
    preferences.consents?.some(
      (entry) =>
        entry.role === role &&
        entry.tool === tool &&
        (tool !== "own" || (!!endpoint && entry.destination === endpoint.address)),
    ) ?? false
  );
}
const keyFor = (project: Project, cut: Cut) => JSON.stringify([project.id, cut.id]);
export function editing(
  store: Store,
  library: MediaLibrary["Service"],
  scratch: string,
  audioHelper: string,
  servers: ReturnType<typeof modelServers>,
  ask: (consent: Consent) => Effect.Effect<boolean, "StorageFailed">,
) {
  setToolTemporaryRoot(scratch);
  // A film and the library may ask for the same note. Recheck it inside this permit.
  const descriptions = Semaphore.makeUnsafe(1);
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
    const installed = yield* search;
    const preferences = yield* store.preferences;
    const tools = [...installed, ...servers.tools(preferences.own)];
    const choices = assignments(
      tools.map((t) => t.info),
      preferences,
      failures,
    );
    return { tools, choices, preferences };
  });
  // A background notification is not consent. The current screens may not be listening.
  let shown: typeof Tools.Type | undefined;
  const refreshTools = Effect.suspend(() => {
    // The user may have signed in again in a terminal. Its CLI cannot confirm that, so let the
    // next job find out instead of blocking the tool until the app restarts.
    for (const [role, failure] of failures) {
      if (failure.reason === "signedOut") {
        failures.delete(role);
      }
    }
    return withChoices(discover);
  }).pipe(Effect.map(({ choices }) => choices));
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
    const endpoint = destination(preferences);
    if (consent.tool === "own" && !endpoint) {
      return false;
    }
    const grant =
      consent.tool === "own" && endpoint ? { ...consent, destination: endpoint.address } : consent;
    if (!(yield* ask(grant))) {
      return false;
    }
    yield* store.savePreferences({
      ...preferences,
      consents: [...(preferences.consents ?? []), grant],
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
  const chooseTool = Effect.fnUntraced(function* (
    role: ToolRole,
    id: ToolChoice,
    explicit?: string | null,
  ) {
    const { tools, preferences: current } = yield* withChoices(known);
    const installed = tools.map((t) => t.info);
    const options = [...toolOptions(role, installed), ...serverOption(role, current.own)];
    if (id && id !== "automatic") {
      if (
        selectTool(options, id) !== id ||
        (explicit && !options.find((o) => o.id === id)?.models?.includes(explicit))
      ) {
        return yield* Effect.fail("InvalidRequest" as const);
      }
    }
    const next = { ...current, [role]: id };
    if (explicit !== undefined && Schema.is(Tool)(id)) {
      const key = role === "describe" ? "describeModel" : "planModel";
      if (explicit === null) {
        delete next[key];
      } else {
        next[key] = { tool: id, model: explicit };
      }
    }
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
  // A resumed queue is pinned to the tool the user confirmed, even across a restart.
  const select = Effect.fnUntraced(function* (role: "describe" | "plan", confirmed?: Tool) {
    const { tools, choices, preferences } = yield* withChoices(known);
    const assignment = choices[role];
    const tool = tools.find((item) => item.info.id === assignment?.tool);
    if (
      !assignment ||
      !tool ||
      (confirmed
        ? confirmed !== assignment.tool
        : shown?.[role]?.tool !== assignment.tool || shown[role]?.model !== assignment.model)
    ) {
      return yield* Effect.fail("ToolMissing" as const);
    }
    if (!hasConsent(preferences, { role, tool: assignment.tool })) {
      return yield* Effect.fail("ConsentRequired" as const);
    }
    const pictureTool =
      shown?.pictures !== choices.pictures
        ? undefined
        : tools.find((item) => item.info.id === choices.pictures);
    return { tool, model: assignment.model, pictureTool };
  });
  const editor = Effect.fnUntraced(function* (expected: Tool) {
    const { tools, choices, preferences } = yield* withChoices(known);
    const tool = tools.find((item) => item.info.id === expected);
    if (
      !tool?.chat ||
      shown?.plan?.tool !== expected ||
      choices.plan?.tool !== expected ||
      shown.plan.model !== choices.plan.model
    ) {
      return yield* Effect.fail("ToolMissing" as const);
    }
    if (!(yield* approve(preferences, { role: "libraryChat", tool: expected }))) {
      return yield* Effect.fail("ConsentRequired" as const);
    }
    const chat = tool.chat;
    const driver: typeof chat = (session) =>
      chat(session).pipe(
        Effect.tap(() => Effect.sync(() => failures.delete("plan"))),
        Effect.tapErrorTag("ToolFailed", remember("plan")),
        Effect.tapErrorTag("ToolTimedOut", remember("plan")),
      );
    return { driver, model: choices.plan.model };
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
  const describe = Effect.fnUntraced(function* (
    assets: ReadonlyArray<MediaAsset>,
    quality: DescriptionQuality,
    language: "en" | "pl",
    report: Report,
    publish: Publish,
    downloads: ReadonlySet<AssetId>,
    confirmed?: Tool,
    onPart?: (id: AssetId, fraction: number) => void,
  ) {
    const { tool, model } = yield* select("describe", confirmed);
    const saved = yield* store.descriptions(assets.map((asset) => asset.id));
    // An explicit refresh keeps the old note searchable until the replacement succeeds.
    const existing = new Map(saved);
    for (const id of existing.keys()) {
      if (store.db.refreshing(id)) {
        existing.delete(id);
      }
    }
    const total = assets.filter((asset) =>
      needsDescription(existing.get(asset.id), quality),
    ).length;
    const partial = new Map<AssetId, number>();
    // A second look may download only the same approved items.
    const loadFrames = descriptionFrames(library, scratch, audioHelper, downloads);
    let done = 0;
    const progress = () =>
      report("describing", done + [...partial.values()].reduce((sum, n) => sum + n, 0), total);
    report("describing", done, total);
    if (!total) {
      return;
    }
    yield* describeFootage(tool, {
      assets,
      existing,
      loadFrames: (asset, input, part) =>
        loadFrames(asset, input, part).pipe(Effect.tap(() => store.checkFile(asset.id))),
      onProgress(id, fraction) {
        partial.set(id, fraction);
        onPart?.(id, fraction);
        progress();
      },
      ...((model !== "default" || tool.info.id === "own") && { model }),
      quality,
      language,
    }).pipe(
      Stream.runForEach((description) =>
        Effect.gen(function* () {
          partial.delete(description.assetId);
          yield* store.saveDescription(description);
          publish({ _tag: "Described", description });
          done++;
          progress();
        }),
      ),
      Effect.tap(() => Effect.sync(() => failures.delete("describe"))),
      Effect.tapErrorTag("ToolFailed", remember("describe")),
      Effect.tapErrorTag("ToolTimedOut", remember("describe")),
    );
  }, Semaphore.withPermit(descriptions));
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
      ...((model !== "default" || tool.info.id === "own") && { model }),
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
    describeBlock: (expected: Tool) =>
      withChoices(known).pipe(
        Effect.map(({ choices }) => {
          const job = choices.jobs.find((item) => item.role === "describe");
          return job?.options.find((option) => option.id === expected)?.blocked ?? "missing";
        }),
      ),
    plan,
    speech,
  };
}
