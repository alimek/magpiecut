# Export

- **MP4.** The finished film with music, voice and titles, in H.264 or H.265, rendered on the Mac.
- **Timeline** for DaVinci Resolve (the free version is enough) or Final Cut Pro, as FCPXML. Shots, voice, music, pictures and titles are separate clips, so the edit can go on there.

## Rules

- Originals of the clips used are copied into the film's folder first. Those in iCloud have to be downloaded.
- A timeline points to those copies, relative to the folder. Move the whole folder, not one file.
- For Resolve each title also gets a marker with its text, in case Resolve doesn't keep its look.

## Limits

- Colour, transitions and effects are left for the editing app.
- The timelines are valid FCPXML 1.10 but haven't been opened in the real apps yet ([issue 11](https://github.com/alimek/magpiecut/issues/11)).

## Code

`FilmRenderer` in `packages/render`, `exportFcpxml` in [`packages/fcpxml`](../../packages/fcpxml/README.md). Screens: [6 and 7](../design/README.md).
