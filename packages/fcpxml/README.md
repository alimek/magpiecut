# Timeline interchange

`exportFcpxml(project, cut, media, { projectFolder, target })` returns an Effect `Result` containing XML text or an export error. Supply a validated cut, an absolute project folder and the resolved files it uses. Generated media paths are relative to that folder. File URLs in the resulting document reveal file locations, so keep it with the user's media.

Use a Live Photo's paired movie for motion or its image for a still. Supply the actual source frame rate for movies. Without one, timed media uses the project rate. Source milliseconds round to the nearest source frame, with ties forward. Clip lengths and timeline offsets use project frames. A connected clip's offset includes its parent's source in-point. Files are assumed to start at zero timecode.

The writer targets [Apple's published FCPXML 1.10 DTD](https://developer.apple.com/documentation/professional-video-applications/document-type-definition). [Blackmagic's Resolve 18.6 guide, page 5](https://documents.blackmagicdesign.com/SupportNotes/DaVinci_Resolve_18.6_New_Features_Guide.pdf#page=5) documents import and export of the newer 1.11 format. Using 1.10 is a compatibility choice. The guide does not guarantee every earlier version or feature. For a bundle, save the text as [Info.fcpxml inside a .fcpxmld directory](https://developer.apple.com/documentation/professional-video-applications/importing-fcpxml-data).

Both targets include source audio when present, separate voice and music lanes, music gain, still graphics and connected Basic Titles. The `davinci` target also adds clip markers with title text and style as a fallback. Check title styling, media links, lane mapping and levels after importing. The `finalcut` target leaves off those extra markers.

To check structure locally, save Apple's code listing as `FCPXMLv1_10.dtd` and run `xmllint --noout --dtdvalid FCPXMLv1_10.dtd Info.fcpxml` for each target. The DTD remains outside the repository. Validation cannot confirm media decoding, template availability or editor behavior.
