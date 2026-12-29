# Footage

Choose Photos albums, the whole Photos library, disk folders or individual files in Library.

## Rules

- A file on disk is identified by its path, size and modification time. If it changes, describe the new file before using it again. When a film loses a file, its shots are empty in the preview and the app names the file. A correction by AI replaces those shots. Export needs every file.
- Originals stay where they are and are only read. The app stores identifiers. Only clips used in a film are copied into its folder.
- Removing a shot from the timeline leaves the original and the descriptions intact. Earlier versions retain the source references they need.
- The app asks for access to Photos after a user action, never on start. When access is denied or limited, it opens the Photos privacy pane in System Settings and re-reads access when the window regains focus; without access, the picker hides search and selection controls and offers adding from disk.
- Browsing never downloads from iCloud. The helper keeps iCloud downloads off unless the user chooses a download or confirms an export with the iCloud count shown. The player downloads only the items it reported missing.
- An edited photo or video is used the way it looks after the edit. Edits that Photos only plays back, such as slow motion, use the camera's file.
- A Live Photo is one item. In a film it is used as a still or as its short video. In the library, its details show the picture when the moving part isn’t on this Mac.
- When ffprobe can't read a video, macOS is asked about it. Only a file that neither can read is reported as damaged, and the error log says what each answered.
- An identifier also finds the item on the user's next Mac when the library is synced with iCloud.

## Shared library

On first start, **Library** asks what the AI may use in films. A saved film still opens on its last version. On the Film tab, choose all described footage or one source before sending the first message.

- Choose whole albums in the Photos picker. The small pictures preview an album. Clicking one selects or clears that entire album. **Whole library** includes everything Photos shares with MagpieCut. Switching back keeps the chosen albums.
- Descriptions and search use names from chosen user albums only. **Whole library** includes all user albums containing the item. Smart and system album names are excluded. On macOS 27 and later, Photos can also supply captions and keywords. A chosen disk folder contributes only its name. Picking a single file shares no folder name.
- Add folders or files from disk. Check the counts and previews, choose the model and sampling rate, then confirm **Describe**. **Add source** returns to the source list. Later additions use the current queue settings.
- Select a source in the sidebar to browse just its items. **Everything** counts each file once. Filter by media type or queue status. The arrow keys move between items. Command-F focuses search and Escape closes the details or clears the search.

- A source can be an album, all of Photos, a folder including subfolders, or a single file. The native file picker chooses disk paths. The library checks for changes on launch, on focus and after a notification from Photos or the file system.
- A folder scan skips hidden files, packages, symbolic links and iCloud Drive placeholders. Download a placeholder in Finder to include it. A changed disk file gets a new identity using the same rules as saved films.
- An item in two sources counts once. When its last source goes away, the item leaves search and the background queue. The original, existing films and saved descriptions stay intact. Choosing the item again brings its notes back. Removing an item’s last source stops a run that includes it. Other unfinished items return to the queue.
- A new source shows **Loading…** until its files are listed. Listing reads only what Photos already knows, including which files are only in iCloud.
- A source that cannot be read is marked unavailable. Its items return on a successful scan. Photos access is never requested by a scan.

The [Library screen](../../apps/desktop/src/renderer/screens/library/library-screen.tsx) reads counts and pages from SQLite. It draws the rows near the window and refreshes the visible page at most four times a second as the queue changes.

See [describing and searching the library](descriptions.md#shared-library) for download approval and the queue.

## Limits

Reading only: nothing is changed or added in Photos.

## Code

[`packages/photos`](../../packages/photos/README.md) with the Swift helper in `native/photos-helper`. The [desktop service](../../apps/desktop/src/main/library.ts) connects sources to the queue.
