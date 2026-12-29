import { AssetId, DESCRIPTION_PROMPT_VERSION } from "@magpiecut/core";
import type { AssetDescription, MediaAsset } from "@magpiecut/core";
import { Effect } from "effect";
import type { AiTool, AskRequest } from "../src/tool.ts";

export const asset = (name: string, durationMs?: number): MediaAsset => ({
  availability: "local",
  ...(durationMs !== undefined && { durationMs }),
  filename: `${name}.mov`,
  height: 1080,
  id: AssetId.make(name),
  isFavorite: false,
  kind: durationMs === undefined ? "photo" : "video",
  source: { _tag: "Disk", path: `/footage/${name}.mov` },
  width: 1920,
});

export const description = (
  name: string,
  changes: Partial<AssetDescription> = {},
): AssetDescription => ({
  assetId: AssetId.make(name),
  describedAt: "2026-01-01T00:00:00.000Z",
  details: "",
  inputQuality: "preview",
  model: "test",
  moments: [],
  promptVersion: DESCRIPTION_PROMPT_VERSION,
  summary: name,
  ...changes,
});

/** Gives the prepared answers in turn and remembers what it was asked. */
export const scriptedTool = (answers: ReadonlyArray<unknown>) => {
  const requests: Array<AskRequest> = [];
  const tool: AiTool = {
    ask: (request) =>
      Effect.sync(() => {
        requests.push(request);
        return { answer: answers[requests.length - 1], model: "test" };
      }),
    info: {
      account: "signedIn",
      cost: { _tag: "Subscription" },
      blocked: null,
      canAnswerAsJson: true,
      canLookAtPictures: true,
      canMakePictures: false,
      id: "claude",
      name: "Test",
      version: "1",
    },
    makePicture: () => Effect.die("not used"),
  };
  return { requests, tool };
};
