# Preview

Plays a cut without rendering it. The preview and the MP4 use the same composition, so what the user sees is what they get.

The chat occupies 480 pixels on the left. Details take 280 pixels beside the picture. As the window narrows, the picture scales down first. The controls hide extra time and resolution information, and details scroll independently. The timeline stays below the picture and details. A reply can stream while the film plays.

## Rules

- When Photos has no local preview of a cloud still, the player marks it as missing. Downloading the missing items also prepares stills. Each finished item is kept, also when another one fails or the download is stopped, and the app names the files it could not use.
- The film is shown as the largest frame of its shape that fits between the notices and the controls, in the middle of the stage.
- **Fit** shows the whole picture over a soft, blurred copy. The app chooses this for important text or when filling would remove more than a quarter of the picture.
- A film that opens from black shows its first clear picture until it is played. Selecting a shot while the film is paused moves the playhead to it, past any transition.
- The user can choose Fill or Fit for a shot in the shot details panel, which shows the result and why the app chose what it did, or give the choice back to the app.
- **Fill** crops around the subject, or the centre if no subject is known. A filled photo zooms slowly around that point. Fitted photos and photos marked as containing important text stay still by default.
- An explicit push, pull or pan replaces that automatic movement on a photo and also works on video. The move follows the subject or the centre of the frame. Colour and movement apply to the shot beneath titles and graphics. The opening and closing fades cover the whole picture.
- During a transition both shots play and their sound crossfades. A dissolve mixes the pictures directly. A dip reaches black or white at the cut. Playback samples the source at the chosen speed, so 120 fps video at 25% supplies a different picture for every frame of a 30 fps film.
- Effects leave the original files untouched. HDR video still uses tone mapping on export.
- Opening titles sit in the lower third. Closing titles are smaller, and captions sit closer to the edge. The words move up when the subject is low or into spare space beside a tall picture. They stay put across a cut.
- White letters and a soft shade from the nearest edge fade in and out together. An opening title also settles gently into place. Even a very short title stays fully visible for at least half its frames.
- Titles and captions fit in two balanced lines at most. Long words and titles shrink to fit. Portrait films leave more room at the top and bottom for phone controls.
- HEIC, TIFF and RAW photos are converted to a temporary copy, because the player can't open them.

## Code

`CutPreview` in `packages/render/src/preview`, the composition in `packages/render/src/composition`, its rules in `packages/render/src/rules.ts`. Screens: [7 and 8](../design/README.md).
