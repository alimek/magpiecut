import { execFile } from "node:child_process";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const compositor = "app.asar.unpacked/node_modules/@remotion/compositor-darwin-arm64";
const tools = ["ffmpeg", "ffprobe", "remotion"];

/**
 * Remotion's tools name their libraries without a folder. macOS refuses that in a signed app, so
 * no film can be made. A Mac with System Integrity Protection turned off doesn't show the problem.
 * The names have to change before signing.
 */
export async function linkLibraries({ appOutDir, packager }) {
  const app = `${packager.appInfo.productFilename}.app`;
  const folder = join(appOutDir, app, "Contents/Resources", compositor);
  const libraries = (await readdir(folder)).filter((name) => name.endsWith(".dylib"));
  await Promise.all(
    [...tools, ...libraries].map(async (name) => {
      const file = join(folder, name);
      const changes = libraries.flatMap((library) => [
        "-change",
        library,
        `@loader_path/${library}`,
      ]);
      const id = libraries.includes(name) ? ["-id", `@loader_path/${name}`] : [];
      await run("install_name_tool", [...changes, ...id, file]);
      // The change breaks the signature, and a build for this Mac isn't signed again.
      await run("codesign", ["--force", "--sign", "-", file]);
      const { stdout } = await run("otool", ["-L", file]);
      const relative = stdout.split("\n").filter((line) => /^\t[^/@]/u.test(line));
      if (relative.length > 0) {
        throw new Error(`${name} looks for libraries without a folder:\n${relative.join("\n")}`);
      }
    }),
  );
  // From another folder a library without one is missing on every Mac.
  await Promise.all(
    ["ffmpeg", "ffprobe"].map((name) => run(join(folder, name), ["-version"], { cwd: "/" })),
  );
}
