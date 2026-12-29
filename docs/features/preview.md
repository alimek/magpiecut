# Preview

Plays a cut without rendering it. The preview and the MP4 use the same composition, so what the user sees is what they get.

## Rules

- A photo moves slowly, always the same way in the same shot.
- Footage fills the frame. Tall pictures in a wide film are cropped a little above the middle, to keep heads in.
- Titles have three looks: opening, subtitle and closing. Titles and pictures fade in and out.
- HEIC, TIFF and RAW photos are converted to a temporary copy, because the player can't open them.

## Code

`CutPreview` in `packages/render/src/preview`, the composition in `packages/render/src/composition`, its rules in `packages/render/src/rules.ts`. Screens: [4 and 5](../design/README.md).
