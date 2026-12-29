# Timeline interchange

`exportFcpxml(project, cut, media, { projectFolder, target })` returns an Effect `Result` containing XML text or an export error. Supply a validated cut, an absolute project folder and the resolved files it uses. Generated media paths are relative to that folder. File URLs in the resulting document reveal file locations, so keep it with the user's media.

Use a Live Photo's paired movie for motion or its image for a still. For stills, omit the frame rate and omit duration or set it to zero. Stills and graphics use a zero-duration asset with a timed `video` element. Supply the actual source frame rate for movies. Without one, timed media uses the project rate. For Final Cut, in-points round to the nearest source frame. For Resolve they round to the nearest film frame, like the MP4 renderer. Ties round forward. Clip lengths and timeline offsets use project frames. A connected clip's offset includes its parent's source in-point. Files are assumed to start at zero timecode.

The writer targets [Apple's published FCPXML 1.10 DTD](https://developer.apple.com/documentation/professional-video-applications/document-type-definition). [Blackmagic's Resolve 18.6 guide, page 5](https://documents.blackmagicdesign.com/SupportNotes/DaVinci_Resolve_18.6_New_Features_Guide.pdf#page=5) documents import and export of the newer 1.11 format. Using 1.10 is a compatibility choice. The guide does not guarantee every earlier version or feature. For a bundle, save the text as [Info.fcpxml inside a .fcpxmld directory](https://developer.apple.com/documentation/professional-video-applications/importing-fcpxml-data).

Both targets include source audio when present, separate voice and music lanes, music gain, still graphics and connected Basic Titles. Voice playback stops at the edited clip boundary, even mid-sentence. The `davinci` target also writes clip markers with title text and style, although Resolve ignored them in the test below. The `finalcut` target leaves off those extra markers.

To check structure locally, save Apple's code listing as `FCPXMLv1_10.dtd` and run `xmllint --noout --dtdvalid FCPXMLv1_10.dtd Info.fcpxml` for each target. The DTD remains outside the repository. Validation cannot confirm media decoding, template availability or editor behavior.

## Effects

Both targets write native Cross Dissolve and Dip To Color Dissolve entries centred on the unchanged spine cut, following this [Resolve XML example](https://github.com/CommandPost/FCPCafe/blob/main/docs/learn/immersive.md). Film edges use opacity fades. Motion keys use the same positions and scales as the composition. Shot sound uses source selection for mute and volume with linear fades for level changes.

A speed change maps a local film clock to the source with two linear time points, including spare footage on both sides. Connected items keep film time. Colour, background blur, automatic sound crossfades and ducking remain in the MP4. The six synthetic effect timelines (both targets and three aspect ratios) passed the 1.10 DTD. The import checks below predate these effects. Their import remains unverified.

## Import check on 29 December 2026

DaVinci Resolve Free 21.2.2 (build 9), macOS. We used Resolve’s internal Scripts menu to import a 245-frame, 1280 × 720 film at 25 fps. The sources were synthetic, including a still and a short movie standing in for the two parts of a Live Photo. We compared stills exported by Resolve with frames from the MagpieCut MP4. No playback or listening test was performed.

- **Import.** Resolve returned no timeline for the bare project. With the project inside a library and event, both a plain `.fcpxml` and a `.fcpxmld` bundle imported. Changing the version to 1.11 gave no advantage. We kept 1.10.
- **Media.** All 11 files linked in a folder containing a space and Ł. After moving the folder, both imports failed until we supplied the new media search folder. Both then referenced all 11 files in the new location. Nine sampled frames from the moved bundle were pixel-identical to the originals.
- **Cuts.** Each shot lasted 35 frames. With just the library and event, Resolve showed source frame 46 instead of 45 at film frame 34 and 18 instead of 17 at frame 70. Resolve conformed 23.976 fps to 25 frame for frame. The writer now compensates with a linear time map for this pair and uses the film clock for Resolve trims. Resolve wrapped the mapped shot in a compound clip. The counters matched on both sides of all six cuts after the changes.

| Film frames (inclusive) | Source                   | First and last source counters in both renders |
| ----------------------- | ------------------------ | ---------------------------------------------- |
| 0–34                    | 23.976 fps               | 12–45                                          |
| 35–69                   | 25 fps portrait          | 10–44                                          |
| 70–104                  | 29.97 fps                | 17–58                                          |
| 105–139                 | 60 fps                   | 48–129                                         |
| 140–174                 | Photo                    | Still 4                                        |
| 175–209                 | Live Photo image         | Still 5                                        |
| 210–244                 | Live Photo movie, 25 fps | 10–44                                          |

- **Sound.** Without asset durations Resolve created compound clips containing a single frame of each WAV. With durations it placed music on A1 for the whole film and voice on A2 at frames 9–28 and 30–49. Resolve’s own FCPXML export showed −12 dB on the music and no gain adjustment on either voice clip. The MP4’s automatic ducking is absent.
- **Picture.** Fill removed the side bars on the portrait shot and the 4:3 photo. The portrait crop was centred differently. The stills stayed static. The transparent dot appeared on V2 at frames 76–97, larger than in the MP4 and without the fade.
- **Titles.** Opening, subtitle and closing arrived as editable Text clips on V3 with the correct words and timing. All were centred in white. The subtitle lost its lower position and background, and the opening and closing lost the dimmed backdrop. Resolve reported zero clip or timeline markers.

## Framing check on 29 December 2026

With the new framing rules, we compared frames 15, 45 and 75 of three synthetic films in Resolve Free 21.2.2 and the MP4. In 16:9, 9:16 and 1:1 the wide screenshot stayed whole and its title appeared below it. The portrait fitted the wide and square films and filled the tall one. The 4:3 picture fitted the tall film and kept the subject near its top right in both crops.

Resolve scales position along with Fill. Compensating for that scale removed a black edge in the first import. The foreground framing agreed, but Resolve showed black margins, static pictures and plain white titles. The MP4 uses blurred margins, a slow zoom on filled photos and a dark title backing.

Final Cut Pro remains untested ([issue 11](https://github.com/alimek/magpiecut/issues/11)).
