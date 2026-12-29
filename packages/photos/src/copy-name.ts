import { createHash } from "node:crypto";
import { extname } from "node:path";
import type { MediaAsset } from "@magpiecut/core";

/**
 * The name of a copy: the one the user knows, plus a few characters of our ID, because every camera
 * has its own `IMG_0001`. The ending comes from the copied file, since an edited photo is often
 * saved in another format. Names are untrusted, so nothing in them may lead out of the folder.
 */
export const copyName = (asset: MediaAsset, copiedFilename: string): string => {
  const stem = asset.filename
    .slice(0, asset.filename.length - extname(asset.filename).length)
    .replaceAll(/[/\\:\p{Cc}]/gu, "-")
    .replace(/^\.+/, "")
    .slice(0, 80);
  const suffix = createHash("sha256").update(asset.id).digest("hex").slice(0, 8);
  const extension = /\.[a-z\d]+$/.exec(copiedFilename.toLowerCase())?.[0] ?? "";
  return `${stem === "" ? "media" : stem}-${suffix}${extension}`;
};
