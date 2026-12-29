import type { Subject, Framing } from "./media.ts";

type Size = { readonly width: number; readonly height: number };
type Picture = {
  readonly subject?: typeof Subject.Type;
  readonly readableText?: boolean;
  readonly framing?: typeof Framing.Type;
};

const clamp = (n: number) => Math.min(1, Math.max(0, n));

// All distances are fractions of the canvas on the corresponding axis.
export function pictureLayout(source: Size, canvas: Size, picture: Picture) {
  const ratio =
    source.width > 0 && source.height > 0 && canvas.width > 0 && canvas.height > 0
      ? (source.width * canvas.height) / (source.height * canvas.width)
      : 1;
  const retained = Math.min(ratio, 1 / ratio);
  const mode = picture.framing ?? (picture.readableText || retained < 0.75 ? "fit" : "fill");
  const fit = mode === "fit";
  const width = fit ? Math.min(1, ratio) : Math.max(1, ratio);
  const height = fit ? Math.min(1, 1 / ratio) : Math.max(1, 1 / ratio);
  const { x, y } = picture.subject ?? { x: 0.5, y: 0.5 };
  // Centre the subject unless doing so would uncover an edge.
  const origin = (size: number, focus: number) =>
    fit ? (1 - size) / 2 : Math.max(1 - size, Math.min(0, 0.5 - size * focus));
  const left = origin(width, x);
  const top = origin(height, y);
  return {
    mode,
    width,
    height,
    left,
    top,
    focusX: clamp(left + x * width),
    focusY: clamp(top + y * height),
    zoom: fit || picture.readableText ? 1 : 1.04,
  };
}

export function titlePlacement(layout: { height: number; width: number; focusY: number }) {
  if (layout.height <= 0.76) {
    return "bottom";
  }
  if (layout.width <= 0.48) {
    return "side";
  }
  return layout.focusY > 0.6 ? "top" : "bottom";
}
