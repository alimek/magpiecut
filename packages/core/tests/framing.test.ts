import { expect, it } from "vite-plus/test";
import { cameraAt } from "../src/effects.ts";
import { pictureLayout } from "../src/framing.ts";

const wide = { width: 16, height: 9 };
const portrait = { width: 9, height: 16 };
const photo = { width: 4, height: 3 };

it("fits the entire picture when fill loses more than a quarter", () => {
  expect(pictureLayout(photo, wide, {}).mode).toBe("fill");
  const layout = pictureLayout(portrait, wide, {});
  expect(layout.mode).toBe("fit");
  expect(layout.height).toBe(1);
  expect(layout.left * 2 + layout.width).toBeCloseTo(1);
  expect(pictureLayout(wide, portrait, {}).width).toBe(1);
});

it("keeps readable pictures still and honours an explicit crop", () => {
  expect(pictureLayout(photo, wide, { readableText: true })).toMatchObject({
    mode: "fit",
    zoom: 1,
  });
  expect(pictureLayout(photo, wide, { readableText: true, framing: "fill" })).toMatchObject({
    mode: "fill",
    zoom: 1,
  });
  expect(pictureLayout(photo, wide, { framing: "fit" }).mode).toBe("fit");
});

it("says why a picture fills the film or shows whole", () => {
  expect(pictureLayout(photo, wide, {}).reason).toBe("similarShape");
  expect(pictureLayout(portrait, wide, {}).reason).toBe("losesTooMuch");
  expect(pictureLayout(portrait, wide, { readableText: true }).reason).toBe("readableText");
  expect(pictureLayout(portrait, wide, { readableText: true, framing: "fill" }).reason).toBe(
    "chosen",
  );
});

it("centres a subject where possible and pins it during the zoom without showing edges", () => {
  for (const [source, canvas] of [
    [portrait, wide],
    [wide, portrait],
  ] as const) {
    for (const n of [0, 0.12, 0.5, 0.85, 1]) {
      const layout = pictureLayout(source, canvas, { framing: "fill", subject: { x: n, y: n } });
      for (const [start, size, focus] of [
        [layout.left, layout.width, layout.focusX],
        [layout.top, layout.height, layout.focusY],
      ] as const) {
        expect(start).toBeLessThanOrEqual(0);
        expect(start + size).toBeGreaterThanOrEqual(1);
        expect(focus).toBeGreaterThanOrEqual(0);
        expect(focus).toBeLessThanOrEqual(1);
        expect(focus + (start + n * size - focus) * layout.zoom).toBeCloseTo(focus);
        if (n === 0.5) {
          expect(focus).toBeCloseTo(0.5);
        }
      }
    }
  }
});

it("keeps the original automatic zoom until a move is chosen, and protects subjects at the edge", () => {
  for (const x of [0, 0.01, 0.35, 0.5, 0.99, 1]) {
    const layout = pictureLayout(wide, wide, { subject: { x, y: 0.76 } });
    expect(cameraAt(layout, undefined, true, 1).scale).toBe(layout.zoom);
    expect(cameraAt(layout, undefined, false, 1).scale).toBe(1);
    expect(cameraAt(layout, "static", true, 1).scale).toBe(1);
    expect(cameraAt(layout, "push", false, 1)).toEqual(cameraAt(layout, "pull", true, 0));
    for (const t of [0, 0.5, 1]) {
      const pose = cameraAt(layout, "panRight", false, t);
      expect(pose).toEqual(cameraAt(layout, "panLeft", false, 1 - t));
      const subject = 0.5 + (x - 0.5) * pose.scale + pose.x;
      expect(subject).toBeGreaterThanOrEqual(-1e-10);
      expect(subject).toBeLessThanOrEqual(1 + 1e-10);
      expect(Math.abs(pose.x)).toBeLessThanOrEqual((pose.scale - 1) / 2);
    }
  }
});
