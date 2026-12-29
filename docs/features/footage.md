# Footage

The user picks albums or single items from Apple Photos and adds files from disk. Photos is the main source, disk the addition.

## Rules

- A file on disk is identified by its path, size and modification time. If it changes, pick it again for a new plan. When a film loses a file, its shots are empty in the preview and the app names the file. A correction by AI replaces those shots. Export needs every file.
- Originals stay where they are and are only read. The app stores identifiers. Only clips used in a film are copied into its folder.
- The app asks for access to Photos after a user action, never on start.
- Browsing never downloads from iCloud. The helper keeps network access off unless the user chooses a download or confirms an export with the iCloud count shown. The player downloads only the items it reported missing.
- An edited photo or video is used the way it looks after the edit. Edits that Photos only plays back, such as slow motion, use the camera's file.
- A Live Photo is one item. In a film it is used as a still or as its short video.
- An identifier also finds the item on the user's next Mac when the library is synced with iCloud.

## Limits

Reading only: nothing is changed or added in Photos.

## Code

[`packages/photos`](../../packages/photos/README.md) with the Swift helper in `native/photos-helper`. Screens: [2 and 3](../design/README.md).
