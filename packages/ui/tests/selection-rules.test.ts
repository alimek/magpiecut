import { describe, expect, it } from "vite-plus/test";
import {
  chooseSelectionItem,
  computeCheckedState,
  computeRangeSlice,
  extendRangeSelection,
  gridCellToIndex,
  indexToGridCell,
  toggleSelectionItem,
} from "../src/rules/selection.ts";

describe("selection rules", () => {
  const order = ["a", "b", "c", "d", "e", "f"];

  it("computes inclusive ranges in both forward and backward directions", () => {
    expect(computeRangeSlice(order, "b", "e")).toEqual(["b", "c", "d", "e"]);
    expect(computeRangeSlice(order, "e", "b")).toEqual(["b", "c", "d", "e"]);
  });

  it("grows, shrinks, and reverses a range selection from its anchor", () => {
    const initial = chooseSelectionItem("b");
    const grown = extendRangeSelection(initial, order, "e");
    expect(grown.selected).toEqual(["b", "c", "d", "e"]);
    expect(grown.anchor).toBe("b");

    // Shrinking back to "c" drops "d" and "e"
    const shrunk = extendRangeSelection(grown, order, "c");
    expect(shrunk.selected).toEqual(["b", "c"]);

    // Reversing past anchor to "a" selects "a" and "b"
    const reversed = extendRangeSelection(shrunk, order, "a");
    expect(reversed.selected).toEqual(["a", "b"]);
  });

  it("preserves previously toggled items when extending a new additive range", () => {
    let state = chooseSelectionItem("a");
    state = toggleSelectionItem(state, order, "d");
    expect(state.selected).toEqual(["a", "d"]);
    expect(state.anchor).toBe("d");

    const extended = extendRangeSelection(state, order, "f");
    expect(extended.selected).toEqual(["a", "d", "e", "f"]);

    // Disabled keys are skipped in range extension
    const withDisabled = extendRangeSelection(state, order, "f", {
      disabledKeys: new Set(["e"]),
    });
    expect(withDisabled.selected).toEqual(["a", "d", "f"]);
  });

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
