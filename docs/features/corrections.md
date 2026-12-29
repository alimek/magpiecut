# Corrections

Ask for a change in the chat or select an item in the timeline. Each saved change appears as a version. The menu under the film name lists films and offers **New film**, **Rename** and **Delete**. The macOS menu bar has the same commands. Deletion asks for confirmation.

Select a shot to adjust framing, speed, colour, movement, sound or the transition to the next shot. **Find footage** searches the film’s source to insert or replace a shot. The video track label also opens search. Click a voice line or the music to open [sound controls](sound.md). Escape closes details. Use the labels on the left of the timeline to reach tracks even when they are empty.

## Rules

- The first cut fixes the film’s aspect ratio. Revisions keep older recordings when their words stay the same. A still can be trimmed from either end. Duplicate cut IDs or version numbers mean the project is damaged. Files with newer fields need a newer app and stay untouched.
- Effects live in each version. Older films open with straight cuts, unchanged colour, normal speed and sound, and the original automatic framing and photo movement. The timeline shows effect markers on shots and transition markers at the cut.
- Changing speed keeps the source start in milliseconds and rounds the new playback time to the nearest whole film frame. Later shots and scenes move by the difference. On the retimed shot a title, picture or line follows the same action and keeps its own duration, up to the film end. Speech stays at natural speed. The music is placed again.
- Moving, inserting or removing a shot breaks transitions between separated neighbours. Reframing preserves effects. Replacing the source resets its look, movement, speed and sound. A trim must leave enough footage for the remaining transitions.
- A cut never changes. Every correction makes a new version, from any earlier one, so the user can always go back.
- Ask for “show the whole picture” to fit a shot, or “fill the frame” to crop it. Shot details offer both choices.
- AI changes only what the instruction needs and says what it changed.
- Each correction records the version it started from. Changed shots and the Back button use that parent. Older files did not record one, so their cuts remain available in the list without a guessed comparison. A recorded parent must exist and have a lower version number.
- In Film, Undo follows the parent and Redo returns along the same path. Picking a version or editing it clears that path. In a text field the shortcuts edit the text.
- The version list shows the request, duration and date. Search appears after ten versions. Opening a film with cuts returns to Film at the last version shown on this Mac, or the latest one if needed.
- Stop interrupts the current reply. The app keeps the submitted correction and any new draft separately on this Mac while a job runs. After cancellation or failure, try again or edit the request. The message returns to the field with a reason and a way to continue.
- Titles, pictures and spoken lines follow the shot they start on. Removing the shot removes them.
- A recording stays as long as its text stays. After an AI correction music stays as long as its brief stays, placed to end with the film. When a change by hand alters the length of the film, the app places the music again so both end together.

## Film chat

A film keeps completed turns with the project. Changing tools preserves the conversation. The editor receives the last twelve turns with shortened replies and can read the current cut. Answers and questions leave the version list alone. A question may offer up to four choices with moments to show. The editor can also show up to eight labelled moments in an answer, for instance the best shots left out. A completed turn stores its elapsed milliseconds and the ordered searches, reads, frame requests, edits and shown moments. Reply text and questions are stored separately. Older turns open without this history.

Each edit checks a whole list of changes. A film change can name an automatically named film, choose the voice language or change the shape before the first version. A later shape change rejects the list. The tool reports the rounded duration and flags cuts through known speech for review. Shots can be added, moved, trimmed, replaced or removed. Titles, voice lines and the music brief can be replaced. Failed lists leave the draft as it was. A successful turn saves its edits together as one version. Cancellation discards the turn until the final atomic save starts.

Chat can change speed, colour, movement, shot sound, the transition into a shot and the film’s opening and closing fades. Set an effect to null to clear it. Chat reads and writes lengths in milliseconds. The app rounds them to film frames and reports the resulting times when the editor reads the draft again.

If a transition needs more footage, the reply identifies each affected shot by its zero-based index and gives the missing milliseconds before or after it. Overlapping transitions and fades report the excess time. The editor can correct the list and try again without losing earlier accepted edits in the turn.

Subscribe to `onJobEvent` before calling `chat(projectId, version, request, tool)`. Use null for a new film. The job reports searches (with moment and file totals), reads, frame requests, staged edits, shown moments, text and questions through `Chat` events. Each accepted list emits `Edited` immediately. Only `CutReady` announces a saved version. Read `getProject` for the conversation and use `cancelJob` to stop a turn.

See [chat](../../apps/desktop/src/renderer/screens/film/chat.tsx), [editing rules](../../packages/core/README.md) and [screens 8 and 9](../design/README.md).
