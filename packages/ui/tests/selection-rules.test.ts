import { describe, expect, it } from "vite-plus/test";
import { computeCheckedState, gridCellToIndex, indexToGridCell } from "../src/rules/selection.ts";

describe("selection rules", () => {
  it("computes checked, unchecked, and mixed checkbox states", () => {
    expect(computeCheckedState(0, 10)).toBe(false);
    expect(computeCheckedState(4, 10)).toBe("mixed");
    expect(computeCheckedState(10, 10)).toBe(true);
    expect(computeCheckedState(0, 0)).toBe(false);
  });

  it("maps between 2D grid coordinates and flat item indices", () => {
    expect(indexToGridCell(0, 4)).toEqual({ row: 0, col: 0 });
    expect(indexToGridCell(9, 4)).toEqual({ row: 2, col: 1 });
    expect(gridCellToIndex(2, 1, 4, 10)).toBe(9);
    expect(gridCellToIndex(2, 2, 4, 10)).toBeNull();
    expect(gridCellToIndex(-1, 0, 4, 10)).toBeNull();
  });
});
