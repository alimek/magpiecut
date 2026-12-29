import { usablePixels } from "../src/tools/shared.ts";
import { describe, expect, it } from "@effect/vitest";
describe("generated artwork", () => {
  it("rejects empty or opaque cutouts even with an alpha channel", () => {
    const opaque = new Uint8Array([0, 0, 0, 255]);
    const clear = new Uint8Array([200, 100, 100, 0]);
    expect(usablePixels(opaque, true)).toBe(false);
    expect(usablePixels(clear, true)).toBe(false);
    expect(usablePixels(clear, false)).toBe(false);
    expect(usablePixels(opaque, false)).toBe(true);
    expect(usablePixels(new Uint8Array([...opaque, ...clear]), true)).toBe(true);
  });
});
