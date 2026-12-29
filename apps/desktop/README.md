# Desktop process

The sandboxed window uses `window.magpie` with the `DesktopApi` type from core.
Every call returns `{ _tag: "Ok", value }` or `{ _tag: "Error", error }`.
Translate the error code. Subscribe to `onJobEvent` before starting work and
unsubscribe on unmount. One job can run at a time. Progress is relative to
the current stage. A zero total means there is no measurable work yet.
Keep listening after a result until `Completed`, `Cancelled` or `Failed`.

- Call `getTools` before the first AI action. An empty list is normal. A null
  assignment means that role is unavailable. Explain that Codex and
  Antigravity keep generated pictures and Antigravity keeps conversations.
  Language in `describe` is the interface language. Existing descriptions are
  shared across films and changing language does not repeat paid work.
- Ask for Photos access only after a user action. `photosAccess` checks the
  current state. Use `thumbnailUrl` for known asset IDs. `getAssets` omits
  missing originals. Replacing the selection with `setFootage` preserves
  references needed by earlier versions.
- Pass the entire `getPreview` result to the player. Its media IDs distinguish
  both parts of a Live Photo. Generated clip paths in the window are opaque
  lookup keys. A cloud-only movie can return `NotOnThisMac` during preview.
- Check `getExportInfo` before export. Show the count of cloud items and warn
  about truncated voice lines. Each export creates a new folder. Pass the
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
A direct read of invalid project or description data returns `DamagedFile`.
Restore the affected JSON file from backup. Moving a damaged description
aside permits describing that item again. Only the preview cache is cleared
automatically on launch.
