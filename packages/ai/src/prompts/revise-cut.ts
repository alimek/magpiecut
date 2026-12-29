import { planCutPrompt } from "./plan-cut.ts";

export const reviseCutPrompt = {
  text: `${planCutPrompt.text}

This time the film exists already, as "currentCut". Change it as "instruction" asks and return the whole film again.
- Change only what the instruction needs. Copy everything else exactly, numbers included.
- Preserve all existing effects unless asked to change them. For a speed change keep the same source action by multiplying durationMs by old speed / new speed. Move later titles and speech with their shots. Keep narration at natural speed.
- The instruction comes before the original brief, also about length.
- A shot whose item is "missing" has lost its file. Put other footage of the same length in its place, or leave the shot out if nothing fits, and say so in changes.
- Keep the id of a scene that stays, even if its contents change. Give a new scene a new id.
- changes: what you changed, for the user to read: 1 to 6 short sentences in the language of the instruction. List only real differences.`,
  version: 4,
} as const;
