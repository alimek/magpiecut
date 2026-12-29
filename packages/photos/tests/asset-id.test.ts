import { AssetId } from "@magpiecut/core";
import { describe, expect, it } from "vite-plus/test";
import { assetIdOf, lookupOf } from "../src/asset-id.ts";

describe("finding an item again by its ID", () => {
  it("prefers the identifier that also works on another Mac", () => {
    const id = assetIdOf({ _tag: "Photos", cloudIdentifier: "C:1:x", localIdentifier: "L/1" });

    expect(lookupOf(id)).toEqual({ identifier: "C:1:x", place: "cloud" });
  });

  it("falls back to the identifier of this Mac, and to the path for a file", () => {
    expect(lookupOf(assetIdOf({ _tag: "Photos", localIdentifier: "L/1" }))).toEqual({
      identifier: "L/1",
      place: "local",
    });
    expect(lookupOf(assetIdOf({ _tag: "Disk", path: "/footage/a:b.mov" }))).toEqual({
      identifier: "/footage/a:b.mov",
      place: "disk",
    });
  });

  it("does not recognise an ID it did not make", () => {
    expect(lookupOf(AssetId.make("invented"))).toBeUndefined();
  });
});
