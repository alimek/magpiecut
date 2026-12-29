import { expect, it } from "vite-plus/test";
import { itemsToDraw } from "../src/rules/lazy-grid.ts";

const rows = (first: number, last: number) =>
  Array.from({ length: (last - first + 1) * 5 }, (_, index) => first * 5 + index);

it("draws the rows near the window and the focused item with its neighbours", () => {
  expect(itemsToDraw(10_000, 5, 100, 103, -1)).toEqual(rows(98, 105));
  expect(itemsToDraw(10_000, 5, 100, 103, 7)).toEqual([6, 7, 8, ...rows(98, 105)]);
  expect(itemsToDraw(10_000, 5, 100, 103, 9999)).toEqual([...rows(98, 105), 9998, 9999]);
  // The whole grid is above or below the window.
  expect(itemsToDraw(12, 5, 90, 93, -1)).toEqual(rows(0, 2).slice(0, 12));
  expect(itemsToDraw(12, 5, -9, -6, -1)).toEqual(rows(0, 2).slice(0, 12));
});
