import { constants } from "node:fs";
import {
  chmod,
  copyFile,
  lstat,
  mkdir,
  mkdtemp,
  realpath,
  rename,
  rm,
  symlink,
} from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

export function linkCodexSignIn(home: string) {
  return linkSignIn(
    join(process.env["CODEX_HOME"] ?? join(homedir(), ".codex"), "auth.json"),
    join(home, ".codex", "auth.json"),
  );
}

function missing(error: unknown) {
  if (error instanceof Error && "code" in error && error.code === "ENOENT") {
    return undefined;
  }
  throw error;
}

/** A write through the link already updates the user's file. A rename replaces the link
 * instead. Save that refresh after the process stops, even when the turn was cancelled. */
export async function linkSignIn(source: string, link: string) {
  await mkdir(dirname(link), { recursive: true });
  const target = await realpath(source).catch(missing);
  const original = target && (await lstat(target, { bigint: true }));
  await symlink(source, link);
  return async () => {
    if (!target || !original || !original.isFile()) {
      return;
    }
    const replacement = await lstat(link).catch(missing);
    if (!replacement?.isFile() || replacement.nlink !== 1 || !replacement.size) {
      return;
    }
    // Stage on the destination volume in a private directory. Never overwrite a sign-in
    // changed or removed in a terminal while the editor was running.
    const folder = await mkdtemp(join(dirname(target), ".magpiecut-"));
    try {
      const file = join(folder, "sign-in");
      await copyFile(link, file, constants.COPYFILE_EXCL);
      await chmod(file, 0o600);
      const current = await lstat(target, { bigint: true }).catch(missing);
      if (
        current?.ino === original.ino &&
        current.ctimeNs === original.ctimeNs &&
        (await realpath(source).catch(missing)) === target
      ) {
        await rename(file, target);
      }
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
  };
}
