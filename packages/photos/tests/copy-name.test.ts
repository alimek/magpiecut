import { AssetId } from "@magpiecut/core";
import type { MediaAsset } from "@magpiecut/core";
import { describe, expect, it } from "vite-plus/test";
import { copyName } from "../src/copy-name.ts";

const asset = (id: string, filename: string): MediaAsset => ({
  availability: "local",
  filename,
  height: 3024,
  id: AssetId.make(id),
  isFavorite: false,
  kind: "photo",
  source: { _tag: "Photos", localIdentifier: id },
  width: 4032,
});

describe("naming a copy", () => {
  it("keeps two items with the same camera name apart", () => {
    const first = copyName(asset("first", "IMG_0001.MOV"), "IMG_0001.MOV");
    const second = copyName(asset("second", "IMG_0001.MOV"), "IMG_0001.MOV");

    expect(first).toMatch(/^IMG_0001-[\da-f]{8}\.mov$/);
    expect(second).not.toBe(first);
  });

  it("takes the ending from the copied file, because edits change the format", () => {
    expect(copyName(asset("a", "IMG_0001.HEIC"), "FullSizeRender.jpg")).toMatch(
      /^IMG_0001-.*\.jpg$/,
    );
  });

  it("never leads out of the folder", () => {
    expect(copyName(asset("a", "../../evil.jpg"), "../x/y.jpg")).not.toMatch(/\/|^\./);
    expect(copyName(asset("a", ""), "")).toMatch(/^media-[\da-f]{8}$/);
  });
});
