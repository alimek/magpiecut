# Desktop process

The sandboxed window uses `window.magpie` with the `DesktopApi` type from core.
Every call returns `{ _tag: "Ok", value }` or `{ _tag: "Error", error }`.
Translate the error code. Subscribe to `onJobEvent` before starting work and
unsubscribe on unmount. One job can run at a time. Progress is relative to
the current stage. A zero total means there is no measurable work yet.
Keep listening after a result until `Completed`, `Cancelled` or `Failed`.

- Call `getTools` before the first AI action. An empty list is normal. A null
  assignment means that role is unavailable. Use `chooseTool` to persist a
  preference. Pass `"automatic"` to reset it, or null to turn the job off.
  `Tools.jobs` lists the candidates, current choice, cost and reasons to wait.
  A missing explicit choice stays unavailable until the person changes it.
  See [tool selection](../../docs/features/tools.md).
  The model name `default` means the tool picks its own model. Explain that Codex and
  Antigravity keep generated pictures and Antigravity keeps conversations.
  Language in `describe` is the interface language. Existing descriptions are
  shared across films and changing language does not repeat paid work.
- Ask for Photos access only after a user action. `photosAccess` checks the
  current state. Use `thumbnailUrl` for known asset IDs. `getAssets` omits
  missing originals. Replacing the selection with `setFootage` preserves
  references needed by earlier versions.
- Pass the entire `getPreview` result to the player. Its media IDs distinguish
  both parts of a Live Photo. Generated clip paths in the window are opaque
  lookup keys. Cloud movies use posters until the user asks for `prepareMedia`.
  Check `missingAssetIds` and refresh the preview when preparation completes.
- `editCut` returns the new version directly. Voice and music jobs send
  `CutReady` with `voiceProblems`. Use `getRecordingUrl(projectId, version, lineId)`
  to listen to one line. Suggest downloading enhanced voices for `onlyBasic`.
  Remind the user to check their rights to use the music they choose.
- Each voice says what it may be used for (`use`), who pays (`cost`) and where it comes from
  (`source`). Show a limit where the voice is chosen, and ask before a voice with `PerUse`.
- To record a line, call `getUserMedia({ audio: true })`, which is when macOS asks for the
  microphone, and `MediaRecorder` with `RECORDING_TYPE` from core. Its default can't be read.
  Pass the bytes to `recordVoiceLine` and keep them until `CutReady`, because the call can answer
  `Busy`. Stop the tracks after each take. `importVoiceLine` opens the system's window for a file.
  Check `microphoneAccess` first: after `denied` only `openMicrophoneSettings` helps. A failed job
  has a `reason`: `nothingSpoken`, `tooLong`, `unreadable` or `unsupportedType`.
- `removeRecording` returns a version without the recording of one line. It is silent until a
  voice or the user speaks it.
- Show `narration` from `getExportInfo` before export: `allows` for the whole film, the `credits`
  to publish with it, and `limitedLineIds`. `Exported` repeats it.
- Check `getExportInfo` before export. Show the count of cloud items and warn
  about truncated voice lines. Each export creates a new folder under Movies/MagpieCut. Pass the
  `Exported` event's session-only folder ID to `showInFinder`. A failed or
  cancelled export can leave completed files in that folder.
- The first MP4 needs an internet connection to install Remotion's Chrome
  Headless Shell. The browser stage reports bytes during the download.
  Remotion can finish populating its cache after a job is cancelled.

Electron's per-user application data folder holds `projects`, `descriptions`
and a disposable preview cache. Project files contain private original
identifiers, including disk paths. Keep them out of diagnostics. Writes flush
a new file before replacing the old one. A damaged or incompatible project
stays untouched and contributes to `listProjects().value.damagedCount`.
A direct read of an invalid project returns `DamagedFile`. Restore it from backup.
A damaged description is moved aside with a `.damaged` suffix and that item
becomes eligible for description again. Only the preview cache is cleared
automatically on launch.
