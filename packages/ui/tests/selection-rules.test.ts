import { describe, expect, it } from "vite-plus/test";
import { computeCheckedState } from "../src/rules/selection.ts";

describe("selection rules", () => {
  it("computes checked, unchecked, and mixed checkbox states", () => {
    expect(computeCheckedState(0, 10)).toBe(false);
    expect(computeCheckedState(4, 10)).toBe("mixed");
    expect(computeCheckedState(10, 10)).toBe(true);
    expect(computeCheckedState(0, 0)).toBe(false);
  });
});
