import type { MusicError, UseTerms } from "@magpiecut/core";
import { Effect, Schema as S } from "effect";

interface MusicProvider {
  readonly use: UseTerms;
  readonly checkKey: (key: string) => Effect.Effect<boolean, "MusicKeyRefused">;
  readonly create: (
    key: string,
    description: string,
    seconds: number,
  ) => Effect.Effect<Uint8Array, MusicError>;
}

// Only what is visible in the field (including any tempo) and the duration cross this boundary.
export function lyriaRequest(description: string, seconds: number) {
  const length = Math.min(300, Math.max(45, Math.round(seconds)));
  return {
    model: "lyria-4",
    input: `${description.trim()}\nDuration: ${length} seconds. Instrumental only, no vocals.`,
    store: false,
    response_format: { type: "audio", mime_type: "audio/mpeg" },
  };
}

const models = S.decodeUnknownOption(S.fromJsonString(S.Struct({ models: S.Array(S.Unknown) })));
const content = S.Struct({ type: S.String, data: S.optionalKey(S.String) });
const interaction = S.decodeUnknownOption(
  S.fromJsonString(
    S.Struct({
      steps: S.Array(S.Struct({ type: S.String, content: S.optionalKey(S.Array(content)) })),
    }),
  ),
);
const audio = S.decodeUnknownOption(S.Uint8ArrayFromBase64);
const problem = S.decodeUnknownOption(
  S.fromJsonString(
    S.Struct({
      error: S.Struct({
        code: S.optionalKey(S.Union([S.String, S.Number])),
        message: S.optionalKey(S.String),
        status: S.optionalKey(S.String),
        details: S.optionalKey(S.Array(S.Struct({ reason: S.optionalKey(S.String) }))),
      }),
    }),
  ),
);

// Never propagate a server message. It could quote the key or the description.
function refusal(status: number, body: string): MusicError {
  const result = problem(body);
  const error = result._tag === "Some" ? result.value.error : undefined;
  const reason = [
    error?.code,
    error?.status,
    error?.message,
    ...(error?.details?.map((d) => d.reason) ?? []),
  ].join(" ");
  if (
    /prohibited_content|recitation|safety|blocklist|content_blocked|blocked by (?:the )?content filter/iu.test(
      reason,
    ) &&
    status === 400
  ) {
    return "MusicBlocked";
  }
  if (
    /billing_disabled|billing (?:is )?(?:disabled|required|not enabled)|enable billing|paid (?:tier|plan|project)|free.tier/iu.test(
      reason,
    ) ||
    status === 402
  ) {
    return "MusicBilling";
  }
  if (status === 429 || /quota|resource_exhausted|rate.limit/iu.test(reason)) {
    return "MusicQuota";
  }
  if (/billing/iu.test(reason)) {
    return "MusicBilling";
  }
  if (status === 401 || status === 403 || /api[ _-]?key|unauthenticated/iu.test(reason)) {
    return "MusicKeyRefused";
  }
  if (status === 408 || status === 504) {
    return "MusicTimeout";
  }
  return "MusicUnreadable";
}

export function readLyria(status: number, body: string): Effect.Effect<Uint8Array, MusicError> {
  if (status !== 200) {
    return Effect.fail(refusal(status, body));
  }
  const result = interaction(body);
  if (result._tag === "Some") {
    for (const step of result.value.steps) {
      if (step.type !== "model_output") {
        continue;
      }
      const data = step.content?.find((part) => part.type === "audio")?.data;
      if (data) {
        const bytes = audio(data);
        if (bytes._tag === "Some" && bytes.value.length) {
          return Effect.succeed(bytes.value);
        }
      }
    }
  }
  return Effect.fail("MusicUnreadable");
}

// Five minutes at 192 kbps takes about 9.6 MB in base64. Count decompressed bytes, even
// when there is no Content-Length. Leaving the loop cancels the rest of the response.
const request = (url: string, key: string, payload?: ReturnType<typeof lyriaRequest>) =>
  Effect.tryPromise({
    try: async (signal) => {
      const response = await fetch(url, {
        signal,
        redirect: "error",
        headers: {
          "x-goog-api-key": key,
          "Content-Type": "application/json",
          "Api-Revision": "2026-05-20",
        },
        ...(payload && { method: "POST", body: JSON.stringify(payload) }),
      });
      const limit = payload && response.ok ? 16 * 1024 * 1024 : 256 * 1024;
      const chunks: Array<Uint8Array> = [];
      let size = 0;
      if (response.body) {
        const stream: AsyncIterable<Uint8Array> = response.body;
        for await (const chunk of stream) {
          size += chunk.byteLength;
          if (size > limit) {
            return null;
          }
          chunks.push(chunk);
        }
      }
      return { status: response.status, body: Buffer.concat(chunks).toString("utf8") };
    },
    catch: () => "MusicOffline" as const,
  }).pipe(
    Effect.flatMap((reply) =>
      reply ? Effect.succeed(reply) : Effect.fail("MusicUnreadable" as const),
    ),
    Effect.timeoutOrElse({
      duration: payload ? 300_000 : 5000,
      orElse: () => Effect.fail("MusicTimeout" as const),
    }),
  );

export function lyria(origin = "https://generativelanguage.googleapis.com"): MusicProvider {
  return {
    use: { allows: "anything", termsUrl: "https://aistudio.google.com/docs/terms" },
    checkKey: (key) =>
      request(origin + "/v1beta/models?pageSize=1", key).pipe(
        Effect.matchEffect({
          onFailure: () => Effect.succeed(false),
          onSuccess: ({ status, body }) =>
            status !== 200 && refusal(status, body) === "MusicKeyRefused"
              ? Effect.fail("MusicKeyRefused" as const)
              : Effect.succeed(status === 200 && models(body)._tag === "Some"),
        }),
      ),
    create: (key, description, seconds) =>
      request(origin + "/v1beta/interactions", key, lyriaRequest(description, seconds)).pipe(
        Effect.flatMap(({ status, body }) => readLyria(status, body)),
      ),
  };
}
