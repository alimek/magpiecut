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
  descriptions: new Map(),
  read: () => Effect.succeed([description("sea")]),
  search: () =>
    Effect.succeed(
      [sea, hill, asset("private")].map(({ id }) => ({
        item: id,
        summary: id,
        startMs: 0,
        endMs: 0,
        kind: "scene",
        quality: "good",
      })),
    ),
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
