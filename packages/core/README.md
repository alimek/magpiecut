# Revising a cut

Call `editCut(cut, edit, context)` with the selected assets, project frame rate, a fresh cut ID, timestamp and instruction. A successful Effect `Result` contains the next version. Invalid edits leave the original intact. Check the error for `findCutProblems` details when video validation fails.

- Address shots by ID. Insert and move use the final zero-based index in chronological order. Trim sets the absolute source in-point in milliseconds and the new length in film frames. Replace keeps the shot ID and length. Stills start at zero.
- Titles, graphics and voice follow the shot containing their first frame, at the same offset from its start. Removing that shot or trimming away the anchor removes the connection. A surviving connection may span shots.
- After every edit, narration plays in order of its new start times. Overlapping lines wait for the preceding line to finish, including overlaps already in the cut. Titles starting with a line wait with it. If several lines share a start, they play in input order and the titles follow the first.
- A line that reaches the film end stops there, even mid-sentence. Its text stays intact. Listen to the ending and shorten or re-record the line if needed. If no time remains for a line to start, it and its matching titles disappear.
- Music stays at its original time. All tracks stop at the new film end. Growing the film never stretches or loops sound.
- Moving shots keeps each scene's slots in order. Other changes shift later scenes by the change in film length. Insertions on a boundary join the next scene, or the last scene when appending. Empty scenes disappear.
- Resize a scene bounded by shot edges from its tail. Shortening can remove entire shots. Growing extends the last shot and fails if the source is too short.

`diffCuts(before, after)` matches stable IDs within each track. Use the signed duration delta for the summary, the before/after records for details and their clip IDs for highlights. A start-only change is `Shifted`, including a move. The UI can group these separately from content changes.
