import path from "node:path";
import { Effect } from "effect";
import { UnsafeMediaPathError } from "../types.ts";

/**
 * Resolves a relative generated-media path inside `projectDir`, rejecting traversal
 * outside the project folder or absolute paths.
 */
export const resolveGeneratedMediaPath = (
  projectDir: string,
  relativePath: string,
): Effect.Effect<string, UnsafeMediaPathError> =>
  Effect.suspend(() => {
    if (relativePath.length === 0 || relativePath.includes("\0") || path.isAbsolute(relativePath)) {
      return Effect.fail(new UnsafeMediaPathError({ path: relativePath }));
    }

    const base = path.resolve(projectDir);
    const resolved = path.resolve(base, relativePath);
    const rel = path.relative(base, resolved);

    if (rel === "" || rel.startsWith("..") || path.isAbsolute(rel)) {
      return Effect.fail(new UnsafeMediaPathError({ path: relativePath }));
    }

    return Effect.succeed(resolved);
  });
