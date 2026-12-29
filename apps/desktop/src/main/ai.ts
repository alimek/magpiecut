import { findVoiceProblems } from "@magpiecut/core";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { describeFootage, findTools, needsDescription, planCut, reviseCut } from "@magpiecut/ai";
import type { AiTool, ToolInfo } from "@magpiecut/ai";
import type {
  DescriptionQuality,
  MediaAsset,
  Project,
  Tools,
  ToolRole,
  Tool,
} from "@magpiecut/core";
import type { MediaLibrary } from "@magpiecut/photos";
import { Effect, Stream } from "effect";
import type { Publish, Report } from "./jobs";
import { publicCut } from "./storage";
import type { Store, Preferences } from "./storage";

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
export function assignments(
  installed: ReadonlyArray<ToolInfo>,
  preferences: Preferences = {},
): Tools {
  const available = (role: typeof ToolRole.Type) => {
    const allowed = installed.filter((info) =>
      role === "pictures"
        ? info.canMakePictures
        : info.canAnswerAsJson && (role === "plan" || info.canLookAtPictures),
    );
    return allowed.find((info) => info.id === preferences[role]) ?? allowed[0];
  };
  const choose = (role: "describe" | "plan") => {
    const match = available(role);
    return match ? { tool: match.id, model: model(match, role) } : null;
  };
  return {
    installed,
    describe: choose("describe"),
    plan: choose("plan"),
    pictures: available("pictures")?.id ?? null,
  };
}
export function editing(store: Store, library: MediaLibrary["Service"], scratch: string) {
  let tools: ReadonlyArray<AiTool> | undefined;
  const getTools = Effect.gen(function* () {
    tools = yield* findTools;
    return assignments(
      tools.map((t) => t.info),
      yield* store.preferences,
    );
  });
  const chooseTool = Effect.fnUntraced(function* (
    role: typeof ToolRole.Type,
    id: typeof Tool.Type,
  ) {
    const next = { ...(yield* store.preferences), [role]: id };
    yield* store.savePreferences(next);
    return yield* getTools;
  });
  const select = Effect.fnUntraced(function* (role: "describe" | "plan") {
    const choices = tools
      ? assignments(
          tools.map((t) => t.info),
          yield* store.preferences,
        )
      : yield* getTools;
    const assignment = choices[role];
    const tool = tools?.find((item) => item.info.id === assignment?.tool);
    if (!assignment || !tool) {
      return yield* Effect.fail("ToolMissing" as const);
    }
    return { tool, model: assignment.model };
  });
  const loadFrames =
    (allowDownload: boolean) => (asset: MediaAsset, quality: "preview" | "high") => {
      const folder = join(scratch, randomUUID());
      const options = {
        maxPixels: quality === "high" ? 1600 : 640,
        allowDownload,
      };
      const duration = asset.durationMs;
      if (asset.kind !== "video" || !duration) {
        return library
          .writePreview(asset, join(folder, "image.jpg"), options)
          .pipe(Effect.map((frame) => [frame]));
      }
      const count = Math.min(quality === "high" ? 12 : 6, Math.ceil(duration / 500));
      const times = Array.from({ length: count }, (_, i) =>
        Math.floor((duration * (i + 0.5)) / count),
      );
      return library.writeFrames(asset, times, folder, options);
    };
  const describe = Effect.fnUntraced(function* (
    assets: ReadonlyArray<MediaAsset>,
    quality: DescriptionQuality,
    language: "en" | "pl",
    report: Report,
    publish: Publish,
  ) {
    const existing = yield* store.descriptions(assets.map((asset) => asset.id));
    const total = assets.filter((asset) =>
      needsDescription(existing.get(asset.id), quality),
    ).length;
    let done = 0;
    report("describing", done, total);
    if (!total) {
      return;
    }
    const { tool, model } = yield* select("describe");
    yield* describeFootage(tool, {
      assets,
      existing,
      // Automatic retries may request larger local frames without iCloud consent.
      loadFrames: loadFrames(quality === "high"),
      ...(model !== "default" && { model }),
      quality,
      language,
    }).pipe(
      Stream.runForEach((description) =>
        Effect.gen(function* () {
          yield* store.saveDescription(description);
          publish({ _tag: "Described", description });
          report("describing", ++done, total);
        }),
      ),
    );
  });
  const plan = Effect.fnUntraced(function* (
    project: Project,
    assets: ReadonlyArray<MediaAsset>,
    report: Report,
    publish: Publish,
    revision?: { version: number; instruction: string },
  ) {
    report("planning", 0, 1);
    const { tool, model } = yield* select("plan");
    const descriptions = yield* store.descriptions(assets.map((asset) => asset.id));
    const options = { ...project, assets, descriptions, ...(model !== "default" && { model }) };
    const from = project.cuts.find((cut) => cut.version === revision?.version);
    if (revision && !from) {
      return yield* Effect.fail("CutMissing" as const);
    }
    const { cut, changes } =
      revision && from
        ? yield* reviseCut(tool, { ...options, from, instruction: revision.instruction })
        : { cut: yield* planCut(tool, options), changes: [] };
    yield* store.write({ ...project, cuts: [...project.cuts, cut] });
    publish({
      _tag: "CutReady",
      cut: publicCut(cut),
      voiceProblems: findVoiceProblems(cut, project.frameRate),
      changes,
    });
    report("planning", 1, 1);
  });
  return { chooseTool, getTools, describe, plan };
}
