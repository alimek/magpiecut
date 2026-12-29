# @magpiecut/audio

Gives a planned cut its sound: every line of the script spoken by a macOS voice, and a music file the user picked. Free, offline, and nothing is sent anywhere.

```ts
import { addMusic, AudioProvider, recordVoiceOver } from "@magpiecut/audio";
import { Effect } from "effect";

const program = Effect.gen(function* () {
  const provider = yield* AudioProvider;
  const { voices } = yield* provider.listVoices("pl-PL");
  const spoken = yield* recordVoiceOver({ cut, newVersion, projectFolder, voiceId: voices[0].id });
  // Each call makes a version, so the next one needs its own `newVersion`.
  return yield* addMusic({ cut: spoken.cut, file, newVersion: another, projectFolder });
});

program.pipe(Effect.provide(AudioProvider.macOS({ helperPath })));
```

`helperPath` is `magpie-audio`, built from `native/audio-helper`. In the packaged app it is in `Contents/Resources`.

## Voice

- `listVoices(language)` gives the best voices first: premium, enhanced, then basic. With `onlyBasic`, suggest downloading a better one in System Settings → Accessibility, under Spoken Content (Read & Speak on newer systems), in the list of system voices. Siri's own voices are not available to apps.
- `recordVoiceOver` speaks only lines without a recording in that voice. Pass `corrections` to change the text of some lines and record just those. Another voice records everything again.
- The result has `problems`: lines that the end of the film cuts off or leaves out. The version is made anyway, so the user can hear it and decide.
- Either every line is recorded, or it fails and leaves nothing behind.

Recordings are WAV files in the project's `voice` folder. Older versions still play theirs, so nothing is overwritten or deleted.

## Music

`addMusic` takes an mp3, m4a, wav, aiff or flac file and copies it to the project's `music` folder. AIFF and Apple Lossless become 24-bit WAV, because Chromium can't play them. The file is read to its end, so a damaged one fails here and not during the render.

How it is placed is described in [`packages/core`](../core/README.md#voice-over-and-music).

**The user is responsible for the rights to the music.** MagpieCut doesn't check them. Say so where the file is picked.

## The helper's protocol

`magpie-audio <command> --name value …` prints one JSON object per line, each with a `type`. A failure ends with a line of type `error` and exit code 1. The messages are defined in [`Output.swift`](../../native/audio-helper/Sources/AudioHelper/Output.swift) and decoded by [`helper.ts`](src/helper.ts); change them together.

- `voices` lists the voices.
- `speak --voice ID --output FILE` speaks the text on stdin into a file. It never plays sound and needs no microphone or speech recognition permission.
- `music --path FILE --wav FILE` measures a music file and converts it if needed.

A text is only ever read aloud. The oldest macOS voices, such as Fred, obey commands inside a text, so they are left out. Eloquence voices do so after a backquote, so it is removed.
