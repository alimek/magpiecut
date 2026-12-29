import { expect, it } from "@effect/vitest";
import type { Voice } from "../src/index.ts";
import { chooseVoices } from "../src/voices.ts";

const voice = (
  name: string,
  language: string,
  quality: Voice["quality"] = "standard",
  kind = "voice",
): Voice => ({ id: `com.apple.${kind}.${name}`, language, name, quality });

const names = (voices: ReadonlyArray<Voice>, language: string) =>
  chooseVoices(voices, language).voices.map(({ name }) => name);

it("offers the best quality first, then the right region", () => {
  const voices = [
    voice("Robot", "en-GB", "standard", "eloquence"),
    voice("Basic", "en-US"),
    voice("Local", "en-GB"),
    voice("Better", "en-US", "enhanced"),
    voice("Best", "en-AU", "premium"),
    voice("Polish", "pl-PL", "premium"),
  ];
  expect(names(voices, "en-GB")).toEqual(["Best", "Better", "Local", "Basic", "Robot"]);
  expect(chooseVoices(voices, "en").onlyBasic).toBe(false);
});

it("says when a language has only basic voices", () => {
  const voices = [voice("Basic", "pl-PL"), voice("Better", "en-US", "enhanced")];
  expect(chooseVoices(voices, "pl")).toMatchObject({
    onlyBasic: true,
    voices: [{ name: "Basic" }],
  });
});

it("doesn't mix languages that only look alike", () => {
  const voices = [voice("Taiwan", "zh-TW"), voice("Mainland", "zh-CN")];
  expect(names(voices, "zh-Hant")).toEqual(["Taiwan"]);
  expect(names(voices, "not a language")).toEqual([]);
});
