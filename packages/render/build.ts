import { cp, rm, readFile, writeFile } from "node:fs/promises";

import { Effect } from "effect";
import { getCompositionServeUrl } from "./src/render/bundle.ts";

const output = new URL("../../apps/desktop/composition/", import.meta.url);
const bundle = await Effect.runPromise(getCompositionServeUrl());
await rm(output, { recursive: true, force: true });
await cp(bundle, output, { recursive: true });
// The studio injects its build directory even for a standalone composition.
const index = new URL("index.html", output);
const html = await readFile(index, "utf8");
await writeFile(
  index,
  html.replace(/window\.remotion_cwd = .*?;<\/script>/u, 'window.remotion_cwd = ".";</script>'),
);
await rm(bundle, { recursive: true, force: true });
