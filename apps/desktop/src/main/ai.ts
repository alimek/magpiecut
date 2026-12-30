import { randomUUID } from "node:crypto";
import {
  ClipId,
  modelAddress,
  findVoiceProblems,
  Tool,
  ToolRole,
  Thinking,
  selectTool,
} from "@magpiecut/core";
import { serverOption } from "./models";
import type { modelServers } from "./models";
import { descriptionPlaces } from "./description-places";
import { descriptionFrames } from "./description-frames";
import {
  setToolTemporaryRoot,
  describeFootage,
  needsDescription,
  discoverTools,
  toolOptions,
  toolFailureReason,
} from "@magpiecut/ai";
import type { ToolInfo } from "@magpiecut/ai";
import type {
  Cut,
  AssetId,
  DescriptionQuality,
  MediaAsset,
  Project,
  Tools,
  ToolChoice,
  ToolModel,
  ToolBlock,
  ToolId,
} from "@magpiecut/core";
import type { MediaLibrary } from "@magpiecut/photos";
import { Effect, Fiber, Stream, Schema, Semaphore } from "effect";
import type { Publish, Report } from "./jobs";
import { publicCut } from "./storage";
import type { Store, Preferences, Consent } from "./storage";

function suggestedModel(info: ToolInfo, role: "describe" | "plan") {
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
        ? [/hydrogen$/u, /flash/u, /carbon$/u]
        : [/neon$/u];
  for (const family of families) {
    const found = info.models?.find(({ id }) => family.test(id));
    if (found) {
      return found.id;
    }
  }
  return info.models?.[0]?.id ?? "default";
}

// Older versions saved the entire Antigravity CLI id. A server model can have
// the same suffix, so only split known Antigravity variants.
function savedModel(
  tool: Tool,
  models: ReadonlyArray<ToolModel>,
  picked: Preferences["planModel"],
) {
  if (!picked || picked.tool !== tool) {
    return undefined;
  }
  let { model, thinking } = picked;
  if (tool === "antigravity" && !models.some((m) => m.id === model)) {
    const suffix = Thinking.literals.find((level) => model.endsWith("-" + level));
    if (suffix) {
      model = model.slice(0, -suffix.length - 1);
      thinking = suffix;
    }
  }
  const found = models.find((m) => m.id === model);
  return (
    found && { tool, model, ...(thinking && found.thinking.includes(thinking) && { thinking }) }
  );
}

function effectiveThinking(
  assignment: NonNullable<Tools["plan"]>,
  role: "describe" | "plan",
  info: ToolInfo,
) {
  if (assignment.tool !== "antigravity" || assignment.thinking) {
    return assignment.thinking;
  }
  const levels = info.models?.find((m) => m.id === assignment.model)?.thinking;
  const preferred = role === "describe" ? "low" : "high";
  return levels?.includes(preferred) ? preferred : levels?.[0];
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
    const chosen = savedModel(match.id, models ?? [], picked);
    const name = match.id === "own" ? models?.[0]?.id : suggestedModel(match, role);
    return chosen ?? (name ? { tool: match.id, model: name } : null);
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
  return tool ? { role: role === "plan" ? "libraryChat" : role, tool } : undefined;
}
function destination(preferences: Preferences) {
  return preferences.own && modelAddress(preferences.own.server.address);
}
const PLACE_WAIT_MS = 15_000;
// Separate from the prompt version. Only a wider disclosure needs fresh consent.
const contextConsent = (role: Consent["role"]) => role === "describe" || role === "libraryChat";
export function hasConsent(preferences: Preferences, { role, tool }: Consent) {
  const endpoint = destination(preferences);
  if (tool === "own" && endpoint?.local && !contextConsent(role)) {
    return true;
  }
  return (
    preferences.consents?.some(
      (entry) =>
        entry.role === role &&
        (!contextConsent(role) || entry.version === 2) &&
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
  // Pictures of the next items are prepared while these requests wait for an answer.
  const requests = Semaphore.makeUnsafe(8);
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
    const grant = {
      ...consent,
      ...(contextConsent(consent.role) && { version: 2 }),
      ...(consent.tool === "own" && endpoint && { destination: endpoint.address }),
    };
    if (!(yield* ask(grant))) {
      return false;
    }
    yield* store.savePreferences({
      ...preferences,
      consents: [...(preferences.consents ?? []), grant],
    });
    return true;
  });
  const requestConsent = Effect.fnUntraced(function* (tool: Tool) {
    const role = "describe";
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
    thinking?: Thinking | null,
  ) {
    const { tools, preferences: current } = yield* withChoices(known);
    const installed = tools.map((t) => t.info);
    const options = [...toolOptions(role, installed), ...serverOption(role, current.own)];
    if (id && id !== "automatic") {
      const model = options.find((o) => o.id === id)?.models?.find((m) => m.id === explicit);
      if (
        selectTool(options, id) !== id ||
        (typeof explicit === "string" && !model) ||
        (thinking && !model?.thinking.includes(thinking))
      ) {
        return yield* Effect.fail("InvalidRequest" as const);
      }
    }
    const next = { ...current, [role]: id };
    if (role === "describe" || role === "plan") {
      const key = role === "describe" ? "describeModel" : "planModel";
      if (!Schema.is(Tool)(id) || typeof explicit !== "string") {
        delete next[key];
      } else {
        next[key] = { tool: id, model: explicit, ...(thinking && { thinking }) };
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
  const select = Effect.fnUntraced(function* (confirmed: Tool) {
    const role = "describe";
    const { tools, choices, preferences } = yield* withChoices(known);
    const assignment = choices[role];
    const tool = tools.find((item) => item.info.id === assignment?.tool);
    if (!assignment || !tool || confirmed !== assignment.tool) {
      return yield* Effect.fail("ToolMissing" as const);
    }
    if (!hasConsent(preferences, { role, tool: assignment.tool })) {
      return yield* Effect.fail("ConsentRequired" as const);
    }
    return {
      tool,
      model: assignment.model,
      thinking: effectiveThinking(assignment, role, tool.info),
    };
  });
  const editor = Effect.fnUntraced(function* (expected: Tool) {
    const { tools, choices, preferences } = yield* withChoices(known);
    const tool = tools.find((item) => item.info.id === expected);
    if (
      !tool?.chat ||
      shown?.plan?.tool !== expected ||
      choices.plan?.tool !== expected ||
      shown.plan.model !== choices.plan.model ||
      shown.plan.thinking !== choices.plan.thinking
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
    return {
      driver,
      model: choices.plan.model,
      thinking: effectiveThinking(choices.plan, "plan", tool.info),
    };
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
  const locate = descriptionPlaces(store.db, library);
  const describe = Effect.fnUntraced(function* (
    assets: ReadonlyArray<MediaAsset>,
    quality: DescriptionQuality,
    language: "en" | "pl",
    onDescribed: (id: AssetId) => void,
    downloads: ReadonlySet<AssetId>,
    confirmed: Tool,
    onPart: (id: AssetId, fraction: number) => void,
  ) {
    const { tool, model, thinking } = yield* select(confirmed);
    const saved = yield* store.descriptions(assets.map((asset) => asset.id));
    // An explicit refresh keeps the old note searchable until the replacement succeeds.
    const existing = new Map(saved);
    for (const id of existing.keys()) {
      if (store.db.refreshing(id)) {
        existing.delete(id);
      }
    }
    // Lookups run alongside frame preparation and are cancelled with this request. The first
    // prompt waits a little for the names, since a note written without one stays that way.
    // Later names still reach video parts, retries and search.
    const located = assets.filter(
      ({ id, location }) => location && needsDescription(existing.get(id), quality),
    );
    const names = yield* Effect.forkChild(
      located.length ? locate(located, language).pipe(Effect.ignore) : Effect.void,
    );
    const named = yield* Effect.forkChild(
      Fiber.await(names).pipe(Effect.timeoutOption(PLACE_WAIT_MS)),
    );
    const loadFrames = descriptionFrames(library, scratch, audioHelper, downloads, language);
    yield* describeFootage(tool, {
      assets,
      requests,
      existing,
      context: (asset) => store.db.context(asset.id),
      loadFrames: (asset, input, part) =>
        loadFrames(asset, input, part).pipe(
          Effect.tap(() => store.checkFile(asset.id)),
          Effect.tap(() => Fiber.await(named)),
        ),
      onProgress: onPart,
      ...((model !== "default" || tool.info.id === "own") && { model }),
      ...(thinking && { thinking }),
      quality,
      language,
    }).pipe(
      Stream.runForEach((description) =>
        Effect.gen(function* () {
          yield* store.saveDescription(description);
          onDescribed(description.assetId);
        }),
      ),
      Effect.tap(() => Effect.sync(() => failures.delete("describe"))),
      Effect.tapErrorTag("ToolFailed", remember("describe")),
      Effect.tapErrorTag("ToolTimedOut", remember("describe")),
    );
  });
  // A retry can only reuse the failed prompt and the same shot in the same version.
  type Picture = { shotId: ClipId; description: string };
  const pendingPictures = new Map<string, Picture>();
  const makePicture = Effect.fnUntraced(function* (
    project: Project,
    from: Cut,
    next: Cut,
    expected: Tool,
    request: Picture | null,
    report: Report,
    publish: Publish,
  ) {
    const key = keyFor(project, from);
    const picture = request ?? pendingPictures.get(key);
    const shot = from.video.find(({ id }) => id === picture?.shotId);
    if (!shot || !picture?.description.trim()) {
      return yield* Effect.fail("InvalidRequest" as const);
    }
    const { tools, choices, preferences } = yield* withChoices(known);
    const tool = tools.find((item) => item.info.id === expected);
    if (!tool || choices.pictures !== expected || shown?.pictures !== expected) {
      return yield* Effect.fail("ToolMissing" as const);
    }
    if (!(yield* approve(preferences, { role: "pictures", tool: expected }))) {
      return yield* Effect.fail("ConsentRequired" as const);
    }
    report("drawing", 0, 1);
    const result = yield* tool
      .makePicture({
        folder: store.directory(project.id),
        aspectRatio: project.brief.aspectRatio,
        prompt: picture.description,
        transparent: true,
      })
      .pipe(Effect.result);
    const voiceProblems = findVoiceProblems(from, project.frameRate);
    if (result._tag === "Failure") {
      const pictureSkipped = {
        tool: expected,
        reason: toolFailureReason(result.failure.message) ?? ("failed" as const),
      };
      failures.set("pictures", pictureSkipped);
      pendingPictures.set(key, picture);
      publish({
        _tag: "CutReady",
        cut: publicCut(from),
        changes: [],
        voiceProblems,
        pictureSkipped,
      });
    } else {
      const graphic = {
        id: ClipId.make(randomUUID()),
        label: picture.description,
        path: result.success,
        startFrame: shot.startFrame,
        durationFrames: shot.durationFrames,
        ...(tool.info.use && { use: tool.info.use }),
      };
      const cut = {
        ...next,
        graphics: [...from.graphics, graphic].toSorted((a, b) => a.startFrame - b.startFrame),
      };
      yield* store.write({ ...project, cuts: [...project.cuts, cut] });
      failures.delete("pictures");
      pendingPictures.delete(key);
      publish({ _tag: "CutReady", cut: publicCut(cut), changes: [], voiceProblems });
    }
    report("drawing", 1, 1);
  });

  return {
    editor,
    requestConsent,
    approveMusic: store.preferences.pipe(
      Effect.flatMap((preferences) => approve(preferences, { role: "music", tool: "codex" })),
    ),
    makePicture,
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
    speech,
  };
}
