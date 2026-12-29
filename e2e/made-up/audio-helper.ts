// The Linux runner has no AVFoundation. Decode the test MP3 all the way through.
import { execFileSync } from "node:child_process";
import { dirname } from "node:path";

const [ffmpeg, command, , file] = process.argv.slice(2);
if (command === "music" && ffmpeg && file) {
  const cwd = dirname(ffmpeg);
  execFileSync(ffmpeg, ["-v", "error", "-xerror", "-i", file, "-f", "null", "-"], {
    cwd,
    env: { ...process.env, LD_LIBRARY_PATH: cwd },
  });
  process.stdout.write(
    JSON.stringify({
      type: "audio",
      converted: false,
      durationMs: 4000,
    }) + "\n",
  );
} else if (command === "levels") {
  process.stdout.write(JSON.stringify({ type: "levels", levels: [0] }) + "\n");
}
