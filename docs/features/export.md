# Export

The user picks one or both:

- **Finished film.** An MP4 with music, voice and titles, rendered on the Mac. This is ticked at first.
- **Project to finish in another app.** A timeline for DaVinci Resolve (the free version is enough) or Final Cut Pro, as FCPXML, for one app at a time. Shots, voice, music, pictures and titles are separate clips, so the edit can go on there.

## Rules

- The film is made in the resolution most of the footage has: 4K when footage that covers a 4K frame is on screen for more than half of the film, otherwise 1080p. A sideways 4K video counts as 4K. The moving part of a Live Photo doesn't. The dialog says why, and More options changes the resolution and the codec. The codec is H.264, which plays everywhere, unless the user picks H.265.
- Films go to `~/Movies/MagpieCut` until the user picks another folder with Change…. The app remembers it for the next exports. The interface only gets the folder as text to show.
- If the chosen folder is gone or can't be written to, the dialog says so and Export waits. The app never makes a missing chosen folder again, because its disk may only be disconnected. It checks again when the user comes back to the window.
- A damaged or incomplete video stops the export, and the message names every such file. The app checks that each MP4 and MOV reaches the end of the part the film uses. A film also stops at a picture that can't be decoded and names its file.
- New iPhones record spatial sound (APAC) next to the ordinary sound. The renderer can't read it, so the MP4 plays the first track it can. A shot with sound but no readable track stops the export at once, and the message names the file.
- If an export fails, the reason is in the error log on this Mac. Help > Show Error Log in Finder opens it.
- Each export gets its own folder, named after the film and its version. Exporting a version again makes another folder. The app builds everything in a private folder on the destination disk, removes it on failure or cancellation and publishes the finished folder in one rename. After a crash it removes the unfinished export at the next start, in whichever folder it was. If that disk is away, it waits until a start when the disk is there.
- Originals of the clips used are copied into the film's folder first. The dialog counts originals in iCloud. Only those specific items may download for this version. If another original leaves the Mac, reopen the dialog for a new count.
- The copies stay only beside a timeline, which plays them. An export of the MP4 alone leaves just the film.
- The timeline stores the full paths to those copies. If you move the film, keep the folder together and point Resolve to the new media folder when importing.
- In Resolve, use the Text clips to edit the words. Resolve ignored the title markers in our test.
- Before and after export, the app reports the strictest terms and combined credits for narration and generated pictures. It names the lines and pictures that set them. A graphic without terms or a line in a macOS voice makes the film private, and a private film shows no credits: they are for publishing. Check reference and third-party rights separately. See [Sound](sound.md).

## Limits

- A video of full length with damaged data inside is still copied into a project without a word. Only making a film decodes the whole picture.
- FCPXML includes editable dissolves and dips, film fades, speed maps, movement keyframes, shot gain, mute and sound fades. The new effect fields have passed the FCPXML 1.10 DTD check. Their import in Resolve and Final Cut remains untested. Check dip colours, keyframes, fades and timing after import.
- Only the MP4 includes colour adjustments and looks, blurred margins, automatic audio crossfades and ducking, graphic fades and title shading. Film fades in the timeline affect the first and last shots. The MP4 also fades any overlays.
- Photos only tells how long the moving part of a Live Photo is once it is copied, usually 1.5 to 3 seconds. When a shot asks for more, export starts it earlier and then plays it slower, down to 7%, until it fits with its transitions. The preview does the same down to 25% for the ones it has already copied. Before that, the picture may stand still at the end of the shot.
- Resolve Free 21.2.2 imported both FCPXML 1.10 files and bundles. All six cuts matched the test MP4. A 23.976 fps shot in a 25 fps film came in as a compound clip.
- Resolve kept the full fitted picture and the subject crop in our three test formats. Fitted pictures have black margins in Resolve. That test predates movement keyframes. Check title size and placement.
- Final Cut Pro has not been tested yet ([issue 90](https://github.com/alimek/magpiecut/issues/90)).

## Code

`FilmRenderer` in `packages/render`, `exportFcpxml` in [`packages/fcpxml`](../../packages/fcpxml/README.md). Screens: [11 and 12](../design/README.md).
