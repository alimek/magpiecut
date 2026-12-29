import { requestedPictures } from "../src/plan.ts";
import { usablePixels } from "../src/tools/shared.ts";
import { describe, expect, it } from "@effect/vitest";
import { ClipId, diffCuts } from "@magpiecut/core";
import type { Brief, Cut } from "@magpiecut/core";
import { Effect } from "effect";
import { draftFromCut } from "../src/draft.ts";
import type { Draft } from "../src/draft.ts";
import { planCut, reviseCut, InvalidAnswer } from "../src/index.ts";
import { asset, description, scriptedTool } from "./footage.ts";

const brief: Brief = {
  aspectRatio: "16:9",
  lengthSeconds: 6,
  pace: "calm",
  prompt: "A weekend in the mountains",
  voiceLanguage: "en",
};

type DraftScene = Draft["scenes"][number];

const scene = (id: string, shots: DraftScene["shots"], changes: Partial<DraftScene> = {}) => ({
  id,
  name: id,
  note: "",
  picture: null,
  shots,
  titles: [],
  voice: [],
  ...changes,
});
const shot = (item: string, startMs: number, durationMs: number) => ({
  durationMs,
  item,
  label: item,
  framing: null,
  transitionIn: null,
  speedPercent: null,
  movement: null,
  colour: null,
  sound: null,
  startMs,
});
const film = (...scenes: Draft["scenes"]) => ({
  fadeInFrames: 0,
  fadeOutFrames: 0,
  music: null,
  scenes,
});
const line = (text: string, startMs: number) => ({ startMs, text });
const good = film(scene("s1", [shot("a1", 1000, 3000)]), scene("s2", [shot("a2", 0, 3000)]));

const options = {
  assets: [asset("road", 10_000), asset("cabin")],
  brief,
  cuts: [],
  descriptions: new Map(
    [description("road"), description("cabin")].map((known) => [known.assetId, known]),
  ),
  frameRate: { denominator: 1, numerator: 25 },
};

const plan = (...answers: ReadonlyArray<unknown>) => {
  const { requests, tool } = scriptedTool(answers);
  return planCut(tool, options).pipe(Effect.map((cut) => ({ cut, requests })));
};

const revise = (from: Cut, cuts: ReadonlyArray<Cut>, draft: Draft) => {
  const { requests, tool } = scriptedTool([{ ...draft, changes: ["Shorter opening."] }]);
  return reviseCut(tool, { ...options, cuts, from, instruction: "Shorten the opening" }).pipe(
    Effect.map((revision) => ({ ...revision, requests })),
  );
};

describe("planning a cut", () => {
  it.effect("keeps capture dates and favourite flags out of both planning and corrections", () =>
    Effect.gen(function* () {
      const { requests, tool } = scriptedTool([good, { ...good, changes: [] }]);
      const input = {
        ...options,
        assets: options.assets.map((item) => ({
          ...item,
          capturedAt: "2026-03-05T13:02:01Z",
          isFavorite: true,
        })),
      };
      const from = yield* planCut(tool, input);
      yield* reviseCut(tool, { ...input, from, cuts: [from], instruction: "Keep the order" });
      expect(requests).toHaveLength(2);
      for (const { prompt } of requests) {
        expect(prompt).not.toMatch(/2026-03-05|capturedAt|favou?rite/iu);
      }
    }),
  );
  it.effect("keeps the subject and readable text when the user asks for the whole picture", () =>
    Effect.gen(function* () {
      const known = description("road", { subject: { x: 0.1, y: 0.8 }, readableText: true });
      const { tool } = scriptedTool([good]);
      const from = yield* planCut(tool, {
        ...options,
        descriptions: new Map([...options.descriptions, [known.assetId, known]]),
      });
      expect(from.video[0]).toMatchObject({ subject: known.subject, readableText: true });
      const answer = film(
        scene("s1", [{ ...shot("a1", 1000, 3000), framing: "fit" }]),
        scene("s2", [shot("a2", 0, 3000)]),
      );
      const revision = yield* reviseCut(
        scriptedTool([{ ...answer, changes: ["Show the full image"] }]).tool,
        { ...options, from, cuts: [from], instruction: "Show the whole picture" },
      );
      expect(revision.cut.video[0]).toMatchObject({
        framing: "fit",
        subject: known.subject,
        readableText: true,
      });
    }),
  );

  it.effect("chooses each Live Photo part independently", () =>
    Effect.gen(function* () {
      const draft = film(
        scene("s1", [shot("a1", 100, 3000), shot("a2", 0, 2000), shot("a1-video", 250, 1000)]),
      );
      const { tool } = scriptedTool([draft]);
      const cut = yield* planCut(tool, {
        ...options,
        assets: [{ ...asset("road", 1500), kind: "livePhoto" }, asset("cabin")],
      });
      expect(cut.video[0]).toMatchObject({ livePart: "photo", sourceInMs: 0 });
      expect(cut.video[2]).toMatchObject({ livePart: "video", sourceInMs: 250 });
    }),
  );

  it.effect("places shots one after another on whole frames", () =>
    Effect.gen(function* () {
      const { cut } = yield* plan(good);

      expect(cut.version).toBe(1);
      expect(cut.video).toMatchObject([
        { assetId: "road", durationFrames: 75, sourceInMs: 1000, startFrame: 0 },
        { assetId: "cabin", durationFrames: 75, sourceInMs: 0, startFrame: 75 },
      ]);
      expect(cut.scenes).toMatchObject([{ startFrame: 0 }, { startFrame: 75 }]);
    }),
  );

  it.effect("asks again before placing unbounded shots, films, scenes or text", () =>
    Effect.gen(function* () {
      const long = scene("s", [shot("a2", 0, 600_000)]);
      for (const unsafe of [
        film(scene("s", [shot("a2", 0, 86_400_000)])),
        film(...Array.from({ length: 7 }, () => long)),
        film(...Array.from({ length: 301 }, () => scene("s", [shot("a2", 0, 40)]))),
        film(scene("s", [shot("a2", 0, 6000)], { note: "x".repeat(4001) })),
      ]) {
        const { cut, requests } = yield* plan(unsafe, good);
        expect(requests).toHaveLength(2);
        expect(cut.video).toHaveLength(2);
      }
    }),
  );

  it.effect("keeps a legacy voice clip when its words stay", () =>
    Effect.gen(function* () {
      const { cut } = yield* plan(good);
      const { voiceScript: _script, ...rest } = cut;
      const voice = {
        id: ClipId.make("old"),
        path: "voice/old.wav",
        text: "Hello",
        durationFrames: 10,
        startFrame: 0,
      };
      const old = { ...rest, voice: [voice] };
      const revised = yield* revise(
        old,
        [old],
        film(
          scene("s1", [shot("a1", 1000, 3000)], { voice: [line("Hello", 0)] }),
          scene("s2", [shot("a2", 0, 3000)]),
        ),
      );
      expect(revised.cut.voice).toEqual([voice]);
    }),
  );

  it.effect("sends problems back and takes the corrected plan", () =>
    Effect.gen(function* () {
      const tooLong = film(scene("s1", [shot("a1", 8000, 3000), shot("a7", 0, 3000)]));
      const { cut, requests } = yield* plan(tooLong, good);

      expect(requests).toHaveLength(2);
      expect(requests[1]?.prompt).toContain("A shot of a1 runs 1000 ms past its end");
      expect(requests[1]?.prompt).toContain('There is no footage called "a7"');
      expect(cut.video).toHaveLength(2);
    }),
  );

  it.effect("gives up with the remaining problems after three attempts", () =>
    Effect.gen(function* () {
      const empty = film(scene("s1", []));
      const { requests, tool } = scriptedTool([empty, "nonsense", empty, good]);
      const error = yield* planCut(tool, options).pipe(Effect.flip);

      expect(requests).toHaveLength(3);
      expect(error).toMatchObject({
        _tag: "CutNotPlanned",
        problems: expect.arrayContaining(["The film has no shots."]),
      });
    }),
  );

  it.effect("accepts a film that stays too short when nothing else is wrong", () =>
    Effect.gen(function* () {
      const short = film(scene("s1", [shot("a1", 0, 2000)]));
      const { cut, requests } = yield* plan(short, short, short);

      expect(requests[1]?.prompt).toContain("The film lasts 2 s instead of 6 s");
      expect(requests).toHaveLength(3);
      expect(cut.video).toHaveLength(1);
    }),
  );

  it.effect("sends back near-identical neighbours, but not two moments of one video", () =>
    Effect.gen(function* () {
      const twice = film(scene("s1", [shot("a1", 0, 3000), shot("a1", 3200, 3000)]));
      const apart = film(scene("s1", [shot("a1", 0, 3000), shot("a1", 6000, 3000)]));
      const { cut, requests } = yield* plan(twice, apart);

      expect(requests).toHaveLength(2);
      expect(cut.video[1]?.sourceInMs).toBe(6000);
    }),
  );

  it.effect("sends back a voice line that doesn't fit before the next one", () =>
    Effect.gen(function* () {
      const crowded = film(
        scene("s1", [shot("a1", 0, 6000)], {
          voice: [line("x".repeat(45), 0), line("Then we arrived.", 1000)],
        }),
      );
      const { requests } = yield* plan(crowded, good);

      expect(requests[1]?.prompt).toContain("needs 3 s, but has only 1 s");
    }),
  );
});

describe("revising a cut", () => {
  it.effect("numbers the new version after the latest one, whichever it was made from", () =>
    Effect.gen(function* () {
      const { cut: first } = yield* plan(good);
      const before = structuredClone(first);
      const third: Cut = { ...first, version: 3 };
      const shorter = film(
        scene("s1", [shot("a1", 1000, 1000)]),
        scene("s2", [shot("a2", 0, 3000)]),
      );
      const { changes, cut, requests } = yield* revise(first, [first, third], shorter);

      expect(cut.version).toBe(4);
      expect(first.parentVersion).toBeNull();
      expect(cut.parentVersion).toBe(first.version);
      expect(cut.id).not.toBe(first.id);
      expect(changes).toEqual(["Shorter opening."]);
      expect(first).toEqual(before);
      // The brief asked for 6 s, but the instruction comes first.
      expect(requests).toHaveLength(1);
    }),
  );

  it.effect("keeps recorded voice, music and pictures, and moves them with the film", () =>
    Effect.gen(function* () {
      const spoken = { voice: [{ startMs: 1000, text: "We arrived." }] };
      const { cut: planned } = yield* plan(
        film(scene("s1", [shot("a1", 0, 3000)]), scene("s2", [shot("a2", 0, 3000)], spoken)),
      );
      const clip = { durationFrames: 25, id: ClipId.make("x"), path: "x", startFrame: 100 };
      const first: Cut = {
        ...planned,
        graphics: [{ ...clip, label: "Map" }],
        music: [{ ...clip, durationFrames: 150, gainDb: 0, startFrame: 0, title: "Song" }],
        voiceScript: (planned.voiceScript ?? []).map((spokenLine) => ({
          ...spokenLine,
          recording: { durationMs: 1000, path: "x", voiceId: "voice" },
        })),
      };
      const { cut } = yield* revise(
        first,
        [first],
        film(scene("s1", [shot("a1", 0, 1000)]), scene("s2", [shot("a2", 0, 3000)], spoken)),
      );

      expect(cut.graphics).toMatchObject([{ startFrame: 50 }]);
      expect(cut.voice).toMatchObject([{ durationFrames: 25, startFrame: 50 }]);
      expect(cut.music).toMatchObject([{ durationFrames: 100, startFrame: 0 }]);
    }),
  );

  it.effect("keeps each recording with its own line when two lines say the same", () =>
    Effect.gen(function* () {
      const shots = [shot("a1", 0, 6000)];
      const { cut: planned } = yield* plan(
        film(scene("s1", shots, { voice: [line("Look!", 0), line("Look!", 3000)] })),
      );
      const first: Cut = {
        ...planned,
        voiceScript: (planned.voiceScript ?? []).map((spokenLine, index) => ({
          ...spokenLine,
          recording: { durationMs: 1000, path: `${index}.wav`, voiceId: "voice" },
        })),
      };
      const { cut } = yield* revise(
        first,
        [first],
        film(
          scene("s1", shots, {
            voice: [line("Look!", 0), line("Look!", 2000), line("Look!", 4000)],
          }),
        ),
      );

      expect(cut.voice.map(({ path }) => path)).toEqual(["0.wav", "1.wav"]);
      expect(new Set(cut.voiceScript?.map(({ id }) => id)).size).toBe(3);
    }),
  );

  it.effect("changes only what was asked when the new version is compared with the old one", () =>
    Effect.gen(function* () {
      const { cut: first } = yield* plan(good);
      const { cut } = yield* revise(
        first,
        [first],
        film(
          scene("s1", [shot("a1", 2000, 1000)]),
          scene("s2", [shot("a2", 0, 3000)]),
          scene("s3", [shot("a1", 7000, 1000)]),
        ),
      );

      expect(
        diffCuts(first, cut)
          .changes.filter(({ track }) => track === "video")
          .map(({ _tag }) => _tag),
      ).toEqual(["Changed", "Shifted", "Added"]);
    }),
  );
});

describe("artwork requested by a plan", () => {
  const picture = {
    description: "Yellow boat",
    startMs: 1500,
    durationMs: 5000,
    transparent: true,
  };
  it.effect("keeps the overlay inside its own scene and ignores artwork past the end", () =>
    Effect.gen(function* () {
      const draft = film(
        scene("s1", [shot("a1", 0, 3000)], { picture: { ...picture, startMs: 3000 } }),
        scene("s2", [shot("a2", 0, 3000)], { picture }),
      );
      const { cut } = yield* plan(draft);
      expect(requestedPictures(cut, draft, options.frameRate)).toEqual([
        {
          id: "v1-picture-2",
          startFrame: 113,
          durationFrames: 37,
          label: "Yellow boat",
          transparent: true,
        },
      ]);
      expect(cut.graphics).toEqual([]);
    }),
  );
  it.effect("keeps the film if an optional illustration is malformed", () =>
    Effect.gen(function* () {
      const { cut } = yield* plan({
        ...good,
        scenes: good.scenes.map((s) => ({ ...s, picture: { path: "untrusted.png" } })),
      });
      expect(cut.video).toHaveLength(2);
      expect(cut.graphics).toEqual([]);
    }),
  );
  it.effect("a failed picture keeps the accepted cut without retrying planning", () =>
    Effect.gen(function* () {
      const draft = film(scene("s1", [shot("a1", 0, 6000)], { picture }));
      const { tool } = scriptedTool([draft]);
      const cut = yield* planCut(tool, {
        ...options,
        pictures: {
          folder: "art",
          tool: {
            ...tool,
            makePicture: () =>
              Effect.fail(new InvalidAnswer({ tool: "codex", message: "No picture" })),
          },
          onSkipped: () => undefined,
        },
      });
      expect(cut.video[0]?.durationFrames).toBe(150);
      expect(cut.graphics).toEqual([]);
    }),
  );
  it("rejects empty or opaque cutouts even with an alpha channel", () => {
    const opaque = new Uint8Array([0, 0, 0, 255]);
    const clear = new Uint8Array([200, 100, 100, 0]);
    expect(usablePixels(opaque, true)).toBe(false);
    expect(usablePixels(clear, true)).toBe(false);
    expect(usablePixels(clear, false)).toBe(false);
    expect(usablePixels(opaque, false)).toBe(true);
    expect(usablePixels(new Uint8Array([...opaque, ...clear]), true)).toBe(true);
  });
});

it.effect("keeps all effects and source milliseconds through a correction", () =>
  Effect.gen(function* () {
    const draft = {
      ...film(
        scene("s1", [
          {
            ...shot("a1", 1234, 3000),
            speedPercent: 50,
            colour: "cool",
            sound: { gainDb: -6, muted: false, fadeInFrames: 10, fadeOutFrames: 5 },
          },
          {
            ...shot("a2", 0, 3000),
            movement: "pull",
            transitionIn: { kind: "dipWhite", durationFrames: 10 },
          },
        ]),
      ),
      fadeInFrames: 5,
      fadeOutFrames: 12,
    };
    const { cut } = yield* plan(draft);
    expect(cut.video[0]).toMatchObject({ durationFrames: 75, sourceInMs: 1234, speedPercent: 50 });
    const footage = new Map(options.assets.map((item, i) => ["a" + (i + 1), item]));
    const roundTrip = draftFromCut(cut, footage, options.frameRate);
    expect(roundTrip).toEqual(draft);
    const revision = yield* revise(cut, [cut], roundTrip);
    expect(revision.cut.video).toEqual(cut.video);
  }),
);
it.effect("explains a missing transition handle in source milliseconds on retry", () =>
  Effect.gen(function* () {
    const invalid = film(
      scene("s1", [
        shot("a2", 0, 3000),
        {
          ...shot("a1", 100, 3000),
          speedPercent: 200,
          transitionIn: { kind: "dissolve", durationFrames: 10 },
        },
      ]),
    );
    const { requests } = yield* plan(invalid, good);
    expect(requests[1]?.prompt).toContain("300 ms more footage before shot 2");
    const error = yield* plan(invalid, invalid, invalid).pipe(Effect.flip);
    expect(error).toMatchObject({ _tag: "CutNotPlanned", missingHandle: true });
  }),
);
