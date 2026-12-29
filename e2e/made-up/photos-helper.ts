/**
 * Stands in for `magpie-photos`, which exists only on macOS and would open Apple Photos. It knows
 * the made-up footage only, and answers with the same messages.
 */
import { copyFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { picture, stillOf } from "./stills.ts";

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    "at-ms": { default: [], multiple: true, type: "string" },
    "start-ms": { type: "string" },
    "length-ms": { type: "string" },
    "interval-ms": { type: "string" },
    download: { type: "string" },
    folder: { default: "", type: "string" },
    "max-pixels": { type: "string" },
    output: { default: "", type: "string" },
    path: { default: [], multiple: true, type: "string" },
  },
});
const [command] = positionals;
const [file = ""] = values.path;

const answer = (message: object) => {
  process.stdout.write(`${JSON.stringify(message)}\n`);
};

if (command === "access") {
  answer({ access: "notDetermined", type: "access" });
} else if (command === "files") {
  const info = statSync(file, { bigint: true });
  answer({ type: "file", path: file, stamp: [info.size, info.mtimeNs / 1_000_000_000n].join(":") });
} else if (command === "inspect") {
  for (const path of values.path) {
    answer(
      path.endsWith(".jpg") ? { ...picture, path, type: "picture" } : { path, type: "notPicture" },
    );
  }
} else if (command === "preview") {
  copyFileSync(stillOf(file), values.output);
  answer({ ...picture, path: values.output, type: "image" });
} else if (command === "sample") {
  copyFileSync(stillOf(file), join(values.folder, "0.jpg"));
  answer({ type: "sample", sheets: [[0]], changes: [], hasAudio: false, audioLeadMs: 0 });
} else if (command === "frames") {
  for (const atMs of values["at-ms"]) {
    const path = join(values.folder, `${atMs}.jpg`);
    copyFileSync(stillOf(file), path);
    answer({ ...picture, atMs: Number(atMs), path, type: "image" });
  }
} else {
  answer({ code: "invalidArguments", message: `Not made up: ${command}`, type: "error" });
  process.exitCode = 1;
}
