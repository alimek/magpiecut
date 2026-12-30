import { ClipId, CutId, AssetId, ProjectId } from "@magpiecut/core";
import { describe, it, expect } from "vite-plus/test";
import { assignments, hasConsent } from "../src/main/ai";
import { approvedDownloads, exportFolderName, prepareCut, safeName } from "../src/main/film";

describe("choosing local tools", () => {
  it("leaves roles unassigned on a Mac with no tools", () => {
    expect(assignments([])).toMatchObject({
      installed: [],
      describe: null,
      plan: null,
      pictures: null,
    });
  });
  it("uses a single tool only for its supported roles", () => {
    const tool = {
      id: "claude" as const,
      name: "Claude",
      account: "signedIn" as const,
      cost: { _tag: "Subscription" as const },
      blocked: null,
      version: "1",
      canLookAtPictures: true,
      canAnswerAsJson: true,
      canMakePictures: false,
    };
    expect(assignments([tool])).toMatchObject({
      describe: { tool: "claude", model: "haiku" },
      plan: { tool: "claude", model: "opus" },
      pictures: null,
    });
  });
});

it("keeps both parts of a Live Photo distinct and warns before trimming voice", () => {
  const shot = {
    id: ClipId.make("a"),
    startFrame: 0,
    durationFrames: 25,
    sourceInMs: 0,
    assetId: AssetId.make("live"),
    label: "Beach",
  };
  const voice = {
    id: ClipId.make("v"),
    path: "line.wav",
    text: "Last line",
    startFrame: 40,
    durationFrames: 20,
  };
  const prepared = prepareCut({
    id: CutId.make("film"),
    createdAt: "",
    version: 1,
    instruction: "",
    video: [
      { ...shot, livePart: "photo" },
      { ...shot, id: ClipId.make("b"), startFrame: 25, livePart: "video" },
    ],
    voice: [voice],
    titles: [],
    graphics: [],
    scenes: [],
    music: [],
  });
  expect(new Set(prepared.cut.video.map((clip) => clip.assetId)).size).toBe(2);
  expect(prepared.truncatedVoiceIds).toEqual([voice.id]);
  expect(prepared.cut.voice[0]?.durationFrames).toBe(10);
  expect(voice.durationFrames).toBe(20);
});

it("honors role preferences while a compatible tool remains installed", () => {
  const capabilities = {
    name: "Tool",
    account: "signedIn" as const,
    cost: { _tag: "Subscription" as const },
    blocked: null,
    version: "1",
    canLookAtPictures: true,
    canAnswerAsJson: true,
    canMakePictures: false,
  };
  const claude = { ...capabilities, id: "claude" as const };
  const codex = {
    ...capabilities,
    id: "codex" as const,
    models: ["gpt-7-astra", "gpt-7-luna"].map((id) => ({ id, name: id, thinking: [] })),
  };
  const preference = { plan: "codex", describe: "codex" } as const;
  expect(assignments([claude, codex], preference)).toMatchObject({
    plan: { model: "gpt-7-astra" },
    describe: { model: "gpt-7-luna" },
  });
  expect(assignments([claude], preference).plan).toBeNull();
  expect(assignments([{ ...codex, models: [] }]).plan?.model).toBe("default");
});

it("permits only the originals counted for the confirmed film and version", () => {
  const id = ProjectId.make("film");
  const asset = AssetId.make("cloud");
  const offer = { id, version: 2, token: "counted", downloads: new Set([asset]) };
  expect(approvedDownloads(undefined, id, 2, "counted")).toBeUndefined();
  expect(approvedDownloads(offer, id, 2, undefined)).toBeUndefined();
  expect(approvedDownloads(offer, id, 2, "expired")).toBeUndefined();
  expect(approvedDownloads(offer, ProjectId.make("other"), 2, "counted")).toBeUndefined();
  expect(approvedDownloads(offer, id, 1, "counted")).toBeUndefined();
  const allowed = approvedDownloads(offer, id, 2, "counted");
  expect(allowed?.has(asset)).toBe(true);
  expect(allowed?.has(AssetId.make("evicted"))).toBe(false);
});
it("keeps the export inside one visible film folder", () => {
  expect(safeName("..")).toBe("Film");
  expect(safeName("../Trip:2026")).toBe("-Trip-2026");
  expect(safeName("Łódź")).toBe("Łódź");
});

it("never exports over an earlier export of the same version", () => {
  expect(exportFolderName("Trip", 2, ["Trip v1"])).toBe("Trip v2");
  expect(exportFolderName("Trip", 2, ["trip v2", "Trip v2 2"])).toBe("Trip v2 3");
});

describe("permission to use a tool", () => {
  it("only carries approval across runs of the same job with the same tool", () => {
    const saved = { consents: [{ role: "describe", tool: "codex", version: 2 }] } as const;
    expect(hasConsent({}, saved.consents[0])).toBe(false);
    expect(hasConsent(saved, saved.consents[0])).toBe(true);
    expect(hasConsent(saved, { role: "plan", tool: "codex" })).toBe(false);
    expect(hasConsent(saved, { role: "pictures", tool: "codex" })).toBe(false);
    expect(hasConsent(saved, { role: "music", tool: "codex" })).toBe(false);
    expect(hasConsent(saved, { role: "describe", tool: "claude" })).toBe(false);
  });
  it("asks again before sharing more context with an already approved destination", () => {
    for (const role of ["describe", "libraryChat"] as const) {
      const grant = { role, tool: "codex" } as const;
      expect(hasConsent({ consents: [grant] }, grant)).toBe(false);
      expect(hasConsent({ consents: [{ ...grant, version: 2 }] }, grant)).toBe(true);
    }
    const own = {
      server: { address: "http://localhost:8000/v1", api: "openai", contextTokens: 4096 },
      models: [],
      checked: [],
    } as const;
    expect(hasConsent({ own }, { role: "describe", tool: "own" })).toBe(false);
    expect(
      hasConsent(
        { consents: [{ role: "pictures", tool: "codex" }] },
        { role: "pictures", tool: "codex" },
      ),
    ).toBe(true);
  });
  const available = {
    name: "Local CLI",
    version: "1",
    account: "signedIn",
    cost: { _tag: "Subscription" },
    blocked: null,
    canLookAtPictures: true,
    canAnswerAsJson: true,
    canMakePictures: true,
  } as const;
  const codex = { ...available, id: "codex" as const };
  const google = { ...available, id: "antigravity" as const };
  it("does not substitute another service when an explicit choice is out of quota or off", () => {
    const tools = assignments([{ ...codex, blocked: "limitReached" }, google], {
      describe: "codex",
      plan: null,
    });
    expect(tools.describe).toBeNull();
    expect(tools.plan).toBeNull();
    expect(tools.pictures).toBe("antigravity");
    const options = tools.jobs.find((job) => job.role === "describe")?.options;
    expect(options).toContainEqual(
      expect.objectContaining({ id: "codex", blocked: "limitReached" }),
    );
    expect(options).toContainEqual(expect.objectContaining({ id: "antigravity", blocked: null }));
  });

  it("never spends per-use credit automatically, even on a capable installation", () => {
    const tools = assignments([{ ...codex, cost: { _tag: "PerUse" } }]);
    expect(tools.describe).toBeNull();
    expect(tools.pictures).toBeNull();
    expect(tools.jobs.every((job) => job.selected === null)).toBe(true);
  });

  it("restores old Antigravity ids and drops only levels no longer offered", () => {
    const tool = {
      ...google,
      models: [
        { id: "gemini-4-neon", name: "Gemini Neon", thinking: ["low", "high"] },
        { id: "gemini-4-carbon", name: "Gemini Carbon", thinking: ["medium"] },
      ],
    } as const;
    const picked = assignments([tool], {
      describeModel: { tool: "antigravity", model: "gemini-4-neon-high" },
      planModel: { tool: "antigravity", model: "gemini-4-carbon-high" },
    });
    expect(picked.describe).toEqual({
      tool: "antigravity",
      model: "gemini-4-neon",
      thinking: "high",
    });
    expect(picked.plan).toEqual({ tool: "antigravity", model: "gemini-4-carbon" });
  });

  it("blocks an expired session even if discovery still reports it as signed in", () => {
    const claude = { ...available, id: "claude" as const };
    const failed = new Map([["plan", { tool: "claude", reason: "signedOut" }]] as const);
    const tools = assignments([claude, codex], {}, failed);
    expect(tools.plan).toBeNull();
    expect(tools.jobs.find((job) => job.role === "plan")?.options).toContainEqual(
      expect.objectContaining({ id: "claude", blocked: "signedOut", account: "signedOut" }),
    );
  });

  it("stays with the tool that failed, and never moves its job to another one", () => {
    const failed = new Map([["describe", { tool: "codex", reason: "failed" }]] as const);
    expect(assignments([codex, google], {}, failed).describe?.tool).toBe("codex");
    // Another tool now comes first in the order of preference.
    const claude = { ...available, id: "claude" as const };
    expect(assignments([claude, codex], {}, failed).describe?.tool).toBe("codex");

    const tools = assignments([{ ...codex, blocked: "signedOut" }, google], {}, failed);
    expect(tools.describe).toBeNull();
    expect(tools.plan?.tool).toBe("antigravity");
    expect(tools.jobs.find((job) => job.role === "describe")?.options).toContainEqual(
      expect.objectContaining({ id: "antigravity", blocked: null }),
    );
  });
});

it("keeps model choices separate for describing and editing", () => {
  const tool = {
    id: "codex",
    name: "Codex",
    version: "1",
    account: "signedIn",
    cost: { _tag: "Subscription" },
    blocked: null,
    canLookAtPictures: true,
    canAnswerAsJson: true,
    canMakePictures: false,
    models: ["small", "large"].map((id) => ({ id, name: id, thinking: [] })),
  } as const;
  const choices = assignments([tool], {
    describeModel: { tool: "codex", model: "small" },
    planModel: { tool: "codex", model: "large" },
  });
  expect(choices.describe?.model).toBe("small");
  expect(choices.plan?.model).toBe("large");
});
it("binds a remote model permission to the exact server and job", () => {
  const own = {
    server: { address: "https://example.org/v1", api: "openai", contextTokens: 4096 },
    models: [],
    checked: [],
  } as const;
  const consents = [
    { tool: "own", role: "describe", version: 2, destination: own.server.address },
  ] as const;
  expect(hasConsent({ own, consents }, { role: "describe", tool: "own" })).toBe(true);
  expect(hasConsent({ own, consents }, { role: "chat", tool: "own" })).toBe(false);
  expect(
    hasConsent(
      {
        own: { ...own, server: { ...own.server, address: "https://example.org/other" } },
        consents,
      },
      { role: "describe", tool: "own" },
    ),
  ).toBe(false);
});
