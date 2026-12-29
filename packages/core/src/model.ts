import { Schema as S } from "effect";

export const ModelName = S.NonEmptyString.check(
  S.isMaxLength(200),
  S.isPattern(/^[^\s\p{C}][^\p{C}]*$/u),
);
export const ModelServer = S.Struct({
  address: S.NonEmptyString.check(S.isMaxLength(2048)),
  api: S.Literals(["openai", "anthropic"]),
  contextTokens: S.Int.check(S.isBetween({ minimum: 4096, maximum: 1_000_000 })),
});
export type ModelServer = typeof ModelServer.Type;
export const ModelServerError = S.Literals([
  "ServerUnavailable",
  "WrongAddress",
  "KeyRefused",
  "ModelNotFound",
]);
export const ApiKey = S.NonEmptyString.check(S.isMaxLength(2048), S.isPattern(/^[!-~]+$/u));
export const ModelKeyAction = S.Union([
  S.TaggedStruct("Keep", {}),
  S.TaggedStruct("Remove", {}),
  S.TaggedStruct("Set", {
    value: ApiKey,
  }),
]);
export type ModelKeyAction = typeof ModelKeyAction.Type;

export const ModelCheck = S.Struct({ model: ModelName, pictures: S.Boolean, tools: S.Boolean });
export type ModelCheck = typeof ModelCheck.Type;
export const ServerStatus = S.Struct({
  server: ModelServer,
  hasKey: S.Boolean,
  destination: S.String,
  models: S.Array(ModelName),
  checked: S.Array(ModelCheck),
});

export type ServerStatus = typeof ServerStatus.Type;

/** A credential belongs to one API at one normalized base URL, including its path. */
export function sameModelServer(saved: ModelServer | undefined, draft: ModelServer) {
  const endpoint = modelAddress(draft.address);
  return !!endpoint && saved?.api === draft.api && saved.address === endpoint.address;
}

/** Only numeric private addresses get the HTTP exception. A hostname can resolve elsewhere. */
export function modelAddress(input: string) {
  if (!URL.canParse(input) || /[?#\\\s]/u.test(input)) {
    return undefined;
  }
  const url = new URL(input);
  if (url.username || url.password || !url.hostname) {
    return undefined;
  }
  const host = url.hostname;
  const local = host === "localhost" || host === "[::1]" || /^127(?:\.\d+){3}$/u.test(host);
  const lan =
    /^(?:10\.\d+|192\.168|172\.(?:1[6-9]|2\d|3[01]))\.\d+\.\d+$/u.test(host) ||
    /^\[f[cd][a-f0-9]{2}:/u.test(host);
  if (url.protocol !== "https:" && !(url.protocol === "http:" && (local || lan))) {
    return undefined;
  }
  if (host === "localhost" && url.protocol === "http:") {
    url.hostname = "127.0.0.1";
  }
  if (url.pathname === "/") {
    url.pathname = "/v1";
  }
  const address = url.href.replace(/\/+$/u, "");
  return { address, local, destination: local ? "Nothing leaves this Mac" : address };
}
