# Sound

A film has its own sound, a voice-over and music.

- **Voice-over.** A macOS voice speaks the lines of the plan into files. The user can correct a line and record just that one, or pick another voice, which records everything again.
- **Music.** The user picks an mp3, m4a, wav, aiff or flac file. It is copied into the film's folder and placed to end with the film.
- **Mix.** Music and the sound of the shots get quieter under the voice.

## Rules

- Everything happens on the Mac. Nothing is sent anywhere and nothing is played while recording.
- Each change of sound makes a new version. Older versions keep their recordings.
- When a manual edit changes the film length, the app trims or repeats the music so it still ends with the film.
- The app says when the end of the film cuts a line off.

## Limits

- **Films with a macOS voice are for private use.** Apple's licence allows system voices for personal, non-commercial use, so such a film may not be published. A voice for publishing is [issue 25](https://github.com/alimek/magpiecut/issues/25).
- The user is responsible for the rights to the music.
- No AI tool we run makes speech or music. See [AI tools](../ai-tools.md).

## Code

[`packages/audio`](../../packages/audio/README.md) with the Swift helper in `native/audio-helper`. Placing is in [`packages/core`](../../packages/core/README.md#voice-over-and-music), the mix in `packages/render/src/rules.ts`.
