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

const service = "MagpieCut.Model";
const account = (server: ModelServer, id: string) =>
  opaque(JSON.stringify([server.address, server.api, id]));
const secure = <A>(run: () => Promise<A>) =>
  Effect.tryPromise({ try: run, catch: () => "StorageFailed" as const });
const security = "/usr/bin/security";
const lookup = (id: string) =>
  invoke(security, ["find-generic-password", "-s", service, "-a", id, "-w"]);

export const modelKeys = {
  save: Effect.fnUntraced(function* (server: ModelServer, id: string) {
    if (!(yield* secure(() => safeStorage.isAsyncEncryptionAvailable()))) {
      return yield* Effect.fail("StorageFailed" as const);
    }
    // The renderer can only request this prompt. The system shows the actual destination.
    const key = yield* invoke("/usr/bin/osascript", [
      "-e",
      `on run argv
return text returned of (display dialog ("API key for " & item 1 of argv) default answer "" with hidden answer with title "MagpieCut")
end run`,
      server.address,
    ]);
    if (!key || key.length > 2048) {
      return yield* Effect.fail("InvalidRequest" as const);
    }
    const encrypted = (yield* secure(() => safeStorage.encryptStringAsync(key))).toString("base64");
    const name = account(server, id);
    // All interpolated values have fixed alphabets. Verify the write because interactive
    // security can exit successfully after an individual command failed.
    yield* invoke(
      security,
      ["-i"],
      `add-generic-password -s ${service} -a ${name} -w ${encrypted}\n`,
    );
    if ((yield* lookup(name)) !== encrypted) {
      return yield* Effect.fail("StorageFailed" as const);
    }
  }),
  load: Effect.fnUntraced(function* (server: ModelServer, id: string) {
    const value = yield* lookup(account(server, id));
    return (yield* secure(() => safeStorage.decryptStringAsync(Buffer.from(value, "base64"))))
      .result;
  }),
  remove: (server: ModelServer, id: string) =>
    invoke(security, ["delete-generic-password", "-s", service, "-a", account(server, id)]),
};
