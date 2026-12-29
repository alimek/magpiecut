# @magpiecut/photos

Finds, previews and copies the user's footage from Apple Photos and from disk. It exports one Effect service, `MediaLibrary`, and its errors. Callers get `MediaAsset`s and don't need to know where an item lives.

```ts
import { MediaLibrary } from "@magpiecut/photos";
import { Effect, Stream } from "effect";

const program = Effect.gen(function* () {
  const library = yield* MediaLibrary;
  const [album] = yield* library.listAlbums;
  const [asset] = album ? yield* library.listAssets(album.id) : [];
  if (asset) {
    yield* library.writePreview(asset, "/tmp/preview.jpg", { maxPixels: 512 });
    yield* library.copyOriginal(asset, "/tmp/film").pipe(Stream.runForEach(Effect.log));
  }
});

program.pipe(Effect.provide(MediaLibrary.layer({ ffprobePath, helperPath })));
```

`helperPath` is the `magpie-photos` binary built from `native/photos-helper`. `ffprobePath` is ffprobe from FFmpeg. The app decides where both are.

The methods are documented in [`src/media-library.ts`](src/media-library.ts).

## Rules

- **Downloads.** Listing never downloads. Previews, frames and original copies download only with explicit permission. The fourth argument to `copyOriginal` defaults to false.
- **Edited items.** Photos keeps the camera's file and a finished file of the edit. We use the finished one everywhere, so the size, the length, the frames the AI saw and the copied file all match. Edits that Photos only plays back, such as slow motion, have no finished file, so we use the camera's.
- **Live Photos.** One asset of kind `livePhoto`. Copying gives the picture as `media` and its video as `pairedVideo`.
- **IDs.** An `AssetId` holds the cloud identifier, which also works on the user's next Mac, or else the identifier of this Mac's library, or the file's path. `getAssets` finds items again from IDs alone.

## Errors

| Error             | Meaning                                                         |
| ----------------- | --------------------------------------------------------------- |
| `NoPhotosAccess`  | Access was refused, taken back or never asked for               |
| `MediaGone`       | The album, item or file no longer exists                        |
| `NotOnThisMac`    | It is only in iCloud, and the caller did not allow a download   |
| `DownloadFailed`  | iCloud did not deliver it                                       |
| `MediaUnreadable` | Damaged, unsupported, or not a video when frames were asked for |
| `WriteFailed`     | The target folder is not writable or the disk is full           |
| `HelperMissing`   | `magpie-photos` or ffprobe is not at the given path             |
| `HelperFailed`    | A helper crashed or gave an unknown answer. This is a bug       |

## Photos permission in the signed app

macOS gives the permission to the app that started the helper, so the user sees "MagpieCut" in the prompt and in System Settings. This works when the app starts the helper as an ordinary child process, as this package does. Packaging has to provide:

1. **The app's `Info.plist`** needs `NSPhotoLibraryUsageDescription`, the sentence shown in the prompt. Without it macOS ends the process instead of asking.

   ```xml
   <key>NSPhotoLibraryUsageDescription</key>
   <string>MagpieCut shows your albums so you can choose footage for a film. It only reads your library.</string>
   ```

2. **Entitlements.** Under the hardened runtime, which notarization requires, both the app and `magpie-photos` need:

   ```xml
   <key>com.apple.security.personal-information.photos-library</key>
   <true/>
   ```

3. **The helper** built with `swift build -c release --package-path native/photos-helper`, copied outside the `asar` archive (for example to `Contents/Resources`), and signed with the same team as the app before the app itself is signed.

The helper carries its own [`Info.plist`](../../native/photos-helper/Info.plist) inside the binary with the same sentence, for when it runs by itself. Started from a terminal, it uses the terminal's permission.

Photos has no read-only permission, so the prompt mentions full access. The helper has no code that changes the library.

macOS remembers the answer for a signing identity. An unsigned development build may be asked again after each build.

## The helper's protocol

`magpie-photos <command> --name value …` prints one JSON object per line, each with a `type`. A failure ends with a line of type `error` and exit code 1. The messages are defined in [`Output.swift`](../../native/photos-helper/Sources/PhotosHelper/Output.swift) and decoded by [`helper-messages.ts`](src/helper-messages.ts); change them together.
