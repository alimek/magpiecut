# Preview

Plays a cut without rendering it. The preview and the MP4 use the same composition, so what the user sees is what they get.

## Rules

- When Photos has no local preview of a cloud still, the player marks it as missing. Downloading the missing items also prepares stills.
- The film is shown as the largest frame of its shape that fits between the notices and the controls, in the middle of the stage.
- **Fit** shows the whole picture over a soft, blurred copy. The app chooses this for important text or when filling would remove more than a quarter of the picture.
- **Fill** crops around the subject, or the centre if no subject is known. A filled photo zooms slowly around that point. Fitted photos and photos marked as containing important text stay still.
- Titles use the spare space above, below or beside the picture when possible. A dark box behind the words helps them stand out. Titles without the box, larger in 9:16 and 1:1 films, are [drawn](../design/README.md#screens) and still to be built. Check long titles and small writing, especially on a narrow screen.
- HEIC, TIFF and RAW photos are converted to a temporary copy, because the player can't open them.

## Code

`CutPreview` in `packages/render/src/preview`, the composition in `packages/render/src/composition`, its rules in `packages/render/src/rules.ts`. Screens: [4 and 5](../design/README.md).
