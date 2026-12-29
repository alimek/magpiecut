import { execFile } from "node:child_process";
import { safeStorage } from "electron";
import { Effect } from "effect";
import { opaque } from "./storage";
import type { ModelServer } from "@magpiecut/core";

// Only fixed programs. Neither the password nor its ciphertext appears on the command line.
const invoke = (file: string, args: Array<string>, input = "") =>
  Effect.callback<string, "StorageFailed">((resume) => {
    const child = execFile(file, args, { maxBuffer: 16_384 }, (error, value) => {
      resume(error ? Effect.fail("StorageFailed" as const) : Effect.succeed(value.trim()));
    });
    child.stdin?.on("error", () => undefined);
    child.stdin?.end(input);
    return Effect.sync(() => {
      child.kill();
    });
  });

const account = (server: ModelServer, id: string) =>
  opaque(JSON.stringify([server.address, server.api, id]));
const secure = <A>(run: () => Promise<A>) =>
  Effect.tryPromise({ try: run, catch: () => "StorageFailed" as const });
const security = "/usr/bin/security";
function keychain(service: string, name: string) {
  const lookup = () => invoke(security, ["find-generic-password", "-s", service, "-a", name, "-w"]);

  return {
    has: invoke(security, ["find-generic-password", "-s", service, "-a", name]).pipe(
      Effect.isSuccess,
    ),
    save: Effect.fnUntraced(function* (key: string) {
      if (!(yield* secure(() => safeStorage.isAsyncEncryptionAvailable()))) {
        return yield* Effect.fail("StorageFailed" as const);
      }
      const encrypted = (yield* secure(() => safeStorage.encryptStringAsync(key))).toString(
        "base64",
      );

      // All interpolated values have fixed alphabets. Verify the write because interactive
      // security can exit successfully after an individual command failed.
      yield* invoke(
        security,
        ["-i"],
        `add-generic-password -U -s ${service} -a ${name} -w ${encrypted}\n`,
      );
      if ((yield* lookup()) !== encrypted) {
        return yield* Effect.fail("StorageFailed" as const);
      }
    }),
    load: Effect.gen(function* () {
      const value = yield* lookup();
      return (yield* secure(() => safeStorage.decryptStringAsync(Buffer.from(value, "base64"))))
        .result;
    }),
    remove: invoke(security, ["delete-generic-password", "-s", service, "-a", name]).pipe(
      Effect.asVoid,
    ),
  };
}
const model = (server: ModelServer, id: string) => keychain("MagpieCut.Model", account(server, id));
export const modelKeys = {
  save: (server: ModelServer, id: string, key: string) => model(server, id).save(key),
  load: (server: ModelServer, id: string) => model(server, id).load,
  remove: (server: ModelServer, id: string) => model(server, id).remove,
};

export function musicKeys(test: boolean): ReturnType<typeof keychain> {
  if (!test) {
    return keychain("MagpieCut.Music", "Google");
  }
  // A local test server must never have access to a user's Keychain.
  let saved: string | undefined;
  return {
    has: Effect.sync(() => !!saved),
    save: (key) =>
      Effect.sync(() => {
        saved = key;
        return undefined;
      }),
    load: Effect.suspend(() =>
      saved ? Effect.succeed(saved) : Effect.fail("StorageFailed" as const),
    ),
    remove: Effect.sync(() => {
      saved = undefined;
    }),
  };
}
