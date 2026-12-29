import { expect, it } from "@effect/vitest";
import { Effect } from "effect";
import type { ChatOptions } from "../src/chat/turn.ts";
import { chat } from "../src/chat/turn.ts";
import { asset, description } from "./footage.ts";

const sea = asset("sea", 5000);
const hill = asset("hill");
const options: ChatOptions = {
  request: "A day outside",
  brief: { prompt: "", voiceLanguage: "en", aspectRatio: "16:9", pace: "calm" },
  assets: [sea, hill],
  cuts: [],
  frameRate: { numerator: 25, denominator: 1 },
  resolve: (ids) => Effect.succeed([sea, hill].filter((asset) => ids.includes(asset.id))),
  read: (ids) =>
    Effect.succeed(new Map(ids.map((id) => [id, description(id, { framesPerSecond: 25 })]))),
  search: () =>
    Effect.succeed({
      moments: 2,
      files: 2,
      waiting: 0,
      hits: [sea, hill, asset("private")].map(({ id }) => ({
        item: id,
        summary: id,
        startMs: 0,
        endMs: 0,
        kind: "scene",
        quality: "good",
      })),
    }),
  frames: () => Effect.die("unselected footage must never be opened"),
  emit: () => undefined,
};
const add = { _tag: "add", item: "a1", startMs: 0, durationMs: 3000, label: "Sea" };

it.effect(
  "a rejected batch leaves the last draft intact and the whole turn makes one version",
  () =>
    Effect.gen(function* () {
      const { cut, turn } = yield* chat(
        "claude",
        ({ call }) =>
          Effect.gen(function* () {
            yield* call("edit_film", { changes: [add] });
            const result = yield* call("edit_film", {
              changes: [
                { ...add, item: "a2" },
                { ...add, startMs: 4000 },
              ],
            });
            expect(result.isError).toBe(true);
            yield* call("edit_film", {
              changes: [
                { _tag: "trim", index: 0, startMs: 1000, durationMs: 2000 },
                {
                  _tag: "titles",
                  titles: [{ text: "Sea", style: "opening", startMs: 0, durationMs: 1000 }],
                },
                { _tag: "voice", lines: [{ text: "Hello", startMs: 0 }] },
                { _tag: "music", brief: { description: "Quiet" } },
              ],
            });
          }),
        options,
      );
      expect(turn.version).toBe(1);
      expect(cut?.video).toHaveLength(1);
      expect(cut?.video[0]).toMatchObject({ durationFrames: 50, sourceInMs: 1000 });
      expect(cut?.titles[0]?.durationFrames).toBe(25);
      expect(cut?.voiceScript?.[0]?.text).toBe("Hello");
      expect(cut?.musicBrief?.description).toBe("Quiet");
      if (!cut) {
        return;
      }
      const revision = yield* chat(
        "codex",
        ({ call }) =>
          Effect.gen(function* () {
            yield* call("edit_film", {
              changes: [
                { ...add, item: "a2" },
                { _tag: "move", index: 0, to: 1 },
              ],
            });
            yield* call("edit_film", {
              changes: [
                { _tag: "replace", index: 0, item: "a1", startMs: 0, label: "New" },
                { _tag: "remove", index: 1 },
              ],
            });
          }),
        { ...options, cuts: [cut, { ...cut, version: 2 }], from: cut, conversation: [turn] },
      );
      expect(revision.cut).toMatchObject({
        version: 3,
        parentVersion: 1,
        titles: [],
        video: [{ label: "New" }],
      });
      expect(cut.video[0]?.label).toBe("Sea");
    }),
);

it.effect("only selected footage can be returned, placed or offered as a choice", () =>
  Effect.gen(function* () {
    const { cut, turn } = yield* chat(
      "codex",
      ({ call }) =>
        Effect.gen(function* () {
          expect((yield* call("search_library", { query: "" })).text).not.toContain("private");
          expect((yield* call("read_footage", { ids: ["a1"] })).text).not.toContain("/footage/");
          const moment = { item: "a3", startMs: 0, endMs: 1000 };
          expect((yield* call("look_at", moment)).isError).toBe(true);
          expect((yield* call("read_footage", { ids: ["a3"] })).isError).toBe(true);
          expect((yield* call("edit_film", { changes: [{ ...add, item: "a3" }] })).isError).toBe(
            true,
          );
          const question = { question: "Which?", answers: [{ label: "Sea", moment }] };
          expect((yield* call("ask_user", question)).isError).toBe(true);
          yield* call("ask_user", {
            ...question,
            answers: [{ label: "Sea", moment: { ...moment, item: "a1" } }],
          });
          expect((yield* call("edit_film", { changes: [add] })).isError).toBe(true);
        }),
      options,
    );
    expect(cut).toBeUndefined();
    expect(turn.question?.answers[0]?.moment?.assetId).toBe(sea.id);
  }),
);

const dissolve = {
  _tag: "transition",
  index: 1,
  transitionIn: { kind: "dissolve", durationMs: 400 },
};

it.effect("a rejected dissolve reports both missing handles and rolls back the speed change", () =>
  Effect.gen(function* () {
    const { cut } = yield* chat(
      "codex",
      ({ call }) =>
        Effect.gen(function* () {
          yield* call("edit_film", { changes: [{ ...add, durationMs: 5000 }, add] });
          const before = yield* call("read_film", {});
          const answer = yield* call("edit_film", {
            changes: [{ _tag: "speed", index: 0, speedPercent: 50 }, dissolve],
          });
          expect(answer.isError).toBe(true);
          expect(answer.text).toContain("100 ms more footage after shot index 0");
          expect(answer.text).toContain("200 ms more footage before shot index 1");
          expect(yield* call("read_film", {})).toEqual(before);
        }),
      options,
    );
    expect(cut?.video[0]?.durationFrames).toBe(125);
    expect(cut?.video[0]?.speedPercent).toBeUndefined();
    expect(cut?.video[1]?.transitionIn).toBeUndefined();
  }),
);

it.effect(
  "effects survive another shot's trim, with rounded film times visible to the next edit",
  () =>
    Effect.gen(function* () {
      const sound = { gainDb: -4, muted: false, fadeInMs: 200, fadeOutMs: 120 };
      const fades = { fadeInMs: 400, fadeOutMs: 800 };
      const { cut } = yield* chat(
        "codex",
        ({ call }) =>
          Effect.gen(function* () {
            yield* call("edit_film", {
              changes: [
                add,
                { ...add, startMs: 1000 },
                { _tag: "speed", index: 1, speedPercent: 50 },
                { _tag: "colour", index: 1, colour: "sunset" },
                { _tag: "movement", index: 1, movement: "push" },
                { _tag: "sound", index: 1, sound },
                { ...dissolve, transitionIn: { kind: "dissolve", durationMs: 408 } },
                { _tag: "fades", fades },
              ],
            });
            yield* call("edit_film", {
              changes: [{ _tag: "trim", index: 0, startMs: 0, durationMs: 2000 }],
            });
            const view = yield* call("read_film", {});
            expect(JSON.parse(view.text).untrustedData).toMatchObject({
              durationMs: 8000,
              fades,
              shots: [
                { durationMs: 2000 },
                {
                  atMs: 2000,
                  durationMs: 6000,
                  speedPercent: 50,
                  colour: "sunset",
                  movement: "push",
                  sound,
                  transitionIn: dissolve.transitionIn,
                },
              ],
            });
          }),
        options,
      );
      expect(cut?.video[1]).toMatchObject({
        startFrame: 50,
        durationFrames: 150,
        speedPercent: 50,
        colour: "sunset",
        movement: "push",
        sound: { gainDb: -4, fadeInFrames: 5, fadeOutFrames: 3 },
        transitionIn: { kind: "dissolve", durationFrames: 10 },
      });
      expect(cut).toMatchObject({ version: 1, fadeInFrames: 10, fadeOutFrames: 20 });
    }),
);

it.effect("stills can hold through dissolves but cannot be retimed or given sound", () =>
  Effect.gen(function* () {
    const { cut } = yield* chat(
      "codex",
      ({ call }) => {
        const edit = (...changes: Array<unknown>) => call("edit_film", { changes });
        return Effect.gen(function* () {
          const photo = { ...add, item: "a2", durationMs: 320 };
          yield* edit(photo, photo, photo, dissolve);
          const overlap = yield* edit({ ...dissolve, index: 2 });
          expect(overlap.text).toContain(
            "transition into shot index 1 and transition into shot index 2 overlap on shot index 1 by 80 ms",
          );
          expect((yield* edit({ _tag: "speed", index: 1, speedPercent: 50 })).text).toContain(
            "still at shot index 1 has no playback speed",
          );
          const sound = { gainDb: 2, muted: false, fadeInMs: 0, fadeOutMs: 0 };
          expect((yield* edit({ _tag: "sound", index: 1, sound })).text).toContain(
            "still at shot index 1 has no sound",
          );
          yield* edit({ ...dissolve, transitionIn: null }, { ...dissolve, index: 2 });
        });
      },
      options,
    );
    expect(cut?.video[1]?.transitionIn).toBeUndefined();
    expect(cut?.video[2]?.transitionIn?.kind).toBe("dissolve");
  }),
);

it.effect("references stay with the same items through new pages, reads and shown moments", () =>
  Effect.gen(function* () {
    const found = [hill, sea, hill];
    const { turn, cut } = yield* chat(
      "codex",
      ({ call, text }) =>
        Effect.gen(function* () {
          for (const [offset, expected] of ["a1", "a2", "a1"].entries()) {
            const answer = yield* call("search_library", { query: "", offset });
            expect(JSON.parse(answer.text).untrustedData.hits[0].item).toBe(expected);
          }
          yield* call("read_footage", { ids: ["a2"] });
          text("Try this.");
          yield* call("show_moments", {
            shots: [{ item: "a2", startMs: 150, endMs: 400, label: "Wave" }],
          });
        }),
      {
        ...options,
        assets: [],
        search: ({ offset }) =>
          Effect.succeed({
            hits: found.slice(offset, (offset ?? 0) + 1).map((asset) => ({
              item: asset.id,
              kind: "scene",
              startMs: 0,
              endMs: asset.durationMs ?? 0,
              quality: "good",
              summary: "Outside",
            })),
            files: 2,
            moments: 3,
            waiting: 4,
          }),
      },
    );
    expect(cut).toBeUndefined();
    expect(turn.steps).toEqual([
      ...Array.from({ length: 3 }, () => ({ _tag: "Search", query: "", moments: 3, files: 2 })),
      { _tag: "Read", assetIds: [sea.id] },
      { _tag: "Shots", shots: [{ assetId: sea.id, startMs: 150, endMs: 400, label: "Wave" }] },
    ]);
    expect(turn.durationMs).toBeGreaterThanOrEqual(0);
  }),
);

it.effect("a late shape change refuses the whole batch even from a fresh draft", () =>
  Effect.gen(function* () {
    const first = yield* chat(
      "codex",
      ({ call }) =>
        call("edit_film", {
          changes: [
            { _tag: "film", title: "A wave", aspectRatio: "9:16", voiceLanguage: "pl" },
            add,
          ],
        }).pipe(Effect.asVoid),
      { ...options, automaticName: true },
    );
    expect(first.title).toBe("A wave");
    expect(first.brief).toMatchObject({ aspectRatio: "9:16", voiceLanguage: "pl" });
    if (!first.cut) {
      throw new Error("Missing first cut");
    }
    const second = yield* chat(
      "codex",
      ({ call, text }) =>
        Effect.gen(function* () {
          const result = yield* call("edit_film", {
            changes: [add, { _tag: "film", aspectRatio: "1:1" }],
          });
          expect(result.isError).toBe(true);
          expect(result.text).toContain("locked");
          text("Shape locked.");
        }),
      { ...options, brief: first.brief, cuts: [first.cut] },
    );
    expect(second.cut).toBeUndefined();
    expect(second.brief.aspectRatio).toBe("9:16");
  }),
);
