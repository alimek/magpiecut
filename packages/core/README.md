# Revising a cut

Call `editCut(cut, edit, context)` with the selected assets, project frame rate, a fresh cut ID, timestamp and instruction. A successful Effect `Result` contains the next version. Invalid edits leave the original intact. Check the error for `findCutProblems` details when video validation fails.

- Address shots by ID. Insert and move use the final zero-based index in chronological order. Trim sets the absolute source in-point in milliseconds and the new length in film frames. Replace keeps the shot ID and length. Stills start at zero.
- Titles, graphics and voice follow the shot containing their first frame, at the same offset from its start. Removing that shot or trimming away the anchor removes the connection. A surviving connection may span shots.
- After every edit, narration plays in order of its new start times. Overlapping lines wait for the preceding line to finish, including overlaps already in the cut. Titles starting with a line wait with it. If several lines share a start, they play in input order and the titles follow the first.
- A line that reaches the film end stops there, even mid-sentence. Its text stays intact. Listen to the ending and shorten or re-record the line if needed. If no time remains for a line to start, it and its matching titles disappear.
- Music with a known source duration is placed again when the film changes length. Older music without that duration keeps its placement and stops at the film end.
- Moving shots keeps each scene's slots in order. Other changes shift later scenes by the change in film length. Insertions on a boundary join the next scene, or the last scene when appending. Empty scenes disappear.
- Resize a scene bounded by shot edges from its tail. Shortening can remove entire shots. Growing extends the last shot and fails if the source is too short.

## Effect edits

- `SetSpeed` sets an integer `speedPercent` from 25 through 400, with 100 restoring normal playback. The source span in milliseconds is the frame duration times the playback rate. A speed change rounds the new duration and each title, graphic or narration anchor on that shot to the closest film frame.
- `SetTransition` takes the incoming shot ID and `transitionIn` with a kind and a duration of at least two frames. The timeline retains the edit point. A `MissingHandle` problem names the shot, side and missing source milliseconds. `SetFilmFades` takes `fadeInFrames` and `fadeOutFrames`, zero to disable.
- `SetColour`, `SetMovement` and `SetSound` replace one setting on a shot. Pass null to clear a setting or transition. The schemas in [cut.ts](src/cut.ts) define the ranges. Absent keys keep the previous playback defaults.

## Voice-over and music

A line in `voiceScript` says what is spoken, where it should start and, once recorded, which file it has. `voice` says what really plays. Both use the same IDs.

- `placeVoice(cut, script, version)` lays recordings out at their real length. A line starts where it was planned, or when the line before it ends. Plans are kept, so shortening one line lets the next ones move back.
- `findVoiceProblems(cut, frameRate)` lists recorded lines that the end of the film cuts off or leaves out. It works after any edit.
- `narrationUse(cut)` says what the narration that plays allows, which credits it needs and which lines limit it.
- `setRecording(script, lineId, recording)` gives a line a recording or takes it away. Place the result with `placeVoice`.
- `placeMusic(cut, track, version)` makes music end with the film. A longer file stops there. A shorter one repeats, except when the last repeat would be under 3 seconds: then the film opens without music and the song's own ending closes it.
- `newestCut(cuts)` finds the version to receive a newly generated track.

`diffCuts(before, after)` matches stable IDs within each track. Use the signed duration delta for the summary, the before/after records for details and their clip IDs for highlights. A start-only change is `Shifted`, including a move. The UI can group these separately from content changes.
