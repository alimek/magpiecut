# Export

- **MP4.** The finished film with music, voice and titles, in H.264 or H.265, rendered on the Mac.
- **Timeline** for DaVinci Resolve (the free version is enough) or Final Cut Pro, as FCPXML. Shots, voice, music, pictures and titles are separate clips, so the edit can go on there.

## Rules

- If an export fails, the reason is in the error log on this Mac. Help > Show Error Log in Finder opens it.
- Each export gets its own folder, named after the film and its version. Exporting a version again makes another folder. The app builds everything in a private folder on the destination disk, removes it on failure or cancellation and publishes the finished folder in one rename.
- Originals of the clips used are copied into the film's folder first. The dialog counts originals in iCloud. Only those specific items may download for this version. If another original leaves the Mac, reopen the dialog for a new count.
- The copies stay only beside a timeline, which plays them. An export of the MP4 alone leaves just the film.
- The timeline stores the full paths to those copies. If you move the film, keep the folder together and point Resolve to the new media folder when importing.
- In Resolve, use the Text clips to edit the words. Resolve ignored the title markers in our test.
- Before and after export, the app reports the strictest terms and combined credits for narration and generated pictures. It names the lines and pictures that set them. A graphic without terms or a line in a macOS voice makes the film private, and a private film shows no credits: they are for publishing. Check reference and third-party rights separately. See [Sound](sound.md).

## Limits

- Colour, transitions and effects are left for the editing app.
- Resolve Free 21.2.2 imported both FCPXML 1.10 files and bundles. All six cuts matched the test MP4. A 23.976 fps shot in a 25 fps film came in as a compound clip.
- Resolve kept the full fitted picture and the subject crop in our three test formats. Fitted pictures have black margins in Resolve. To match the MP4, add a blurred background, photo movement, graphic fades, title backings and music ducking. Check title size and placement.
- Final Cut Pro has not been tested yet ([issue 11](https://github.com/alimek/magpiecut/issues/11)).

## Code

`FilmRenderer` in `packages/render`, `exportFcpxml` in [`packages/fcpxml`](../../packages/fcpxml/README.md). Screens: [6 and 7](../design/README.md).
