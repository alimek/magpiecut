import { Effect } from "effect";
import { expect, it } from "vite-plus/test";
import { lyriaRequest, readLyria } from "../src/lyria.ts";

it("asks only for the editable description, duration and instrumental music", () => {
  for (const [seconds, target] of [
    [4, 45],
    [80.8, 81],
    [350, 300],
  ] as const) {
    const request = lyriaRequest("  Gentle guitar, 72 BPM  ", seconds);
    expect(request.input).toBe(
      `Gentle guitar, 72 BPM\nDuration: ${target} seconds. Instrumental only, no vocals.`,
    );
    expect(request.store).toBe(false);
  }
});

it("takes the audio from the model's answer, skipping other steps and the song plan", () => {
  const answer = JSON.stringify({
    steps: [
      { type: "user_input", content: [{ type: "audio", data: "AQID" }] },
      {
        type: "model_output",
        content: [
          { type: "text", text: "Verse" },
          { type: "audio", data: "SUQz" },
        ],
      },
    ],
  });
  expect(Effect.runSync(readLyria(200, answer))).toEqual(new Uint8Array([73, 68, 51]));
});

it("only promises no charge for a blocked description", () => {
  for (const [status, error, reason] of [
    [400, { code: "prohibited_content", message: "blocked" }, "MusicBlocked"],
    [400, { code: 400, message: "Request blocked by safety filters" }, "MusicBlocked"],
    [400, { message: "API key not valid" }, "MusicKeyRefused"],
    [403, { details: [{ reason: "BILLING_DISABLED" }] }, "MusicBilling"],
    [
      429,
      {
        status: "RESOURCE_EXHAUSTED",
        message: "Quota exceeded, check your plan and billing details.",
      },
      "MusicQuota",
    ],
    [400, { code: 400, message: "Invalid parameter" }, "MusicUnreadable"],
  ] as const) {
    expect(Effect.runSync(Effect.flip(readLyria(status, JSON.stringify({ error }))))).toBe(reason);
  }
});

it("rejects malformed, empty and missing audio", () => {
  for (const body of [
    "{",
    "{}",
    '{"steps":[]}',
    ...["", "???"].map((data) =>
      JSON.stringify({
        steps: [{ type: "model_output", content: [{ type: "audio", data }] }],
      }),
    ),
  ]) {
    expect(Effect.runSync(Effect.flip(readLyria(200, body)))).toBe("MusicUnreadable");
  }
});
