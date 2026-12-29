import { Schema } from "effect";
import { Voice, macOSVoice } from "@magpiecut/core";
import { decodeLines } from "./shared.ts";

const InstalledVoice = Schema.Struct({
  type: Schema.Literal("voice"),
  name: Voice.fields.name,
  id: Voice.fields.id,
  language: Voice.fields.language,
  quality: Voice.fields.quality,
});

export const macVoices = (output: string): ReadonlyArray<Voice> =>
  decodeLines(InstalledVoice, output).map(({ type: _type, ...voice }) => ({
    ...voice,
    ...macOSVoice,
  }));
