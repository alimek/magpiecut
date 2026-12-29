# Sound

Select a voice line or the music in the timeline to open the sound panel beside the preview. The track labels open it before any audio is recorded. Escape closes it.

- **Voice-over.** A macOS voice speaks the lines of the script into files. The user can correct a line and record just that one, or pick another voice, which records again every line the user hasn't spoken. The voices speak the language the AI set for the film, or the app's language when it set none. The list says what each may be used for.
- **The user's own voice.** Any line can get a recording made in the app, or an mp3, m4a, wav, aiff or flac file of up to 5 minutes. The app cuts the silence around the words and makes it as loud as a macOS voice. Each line can be played on its own, and its recording removed.
- **Music.** The user can import an mp3, m4a, wav, aiff or flac file or create a track with Google Lyria. It is copied into the film's folder and placed to end with the film. Changing the music level saves a version and applies to all repeats. The track can also be removed.
- **Shot sound.** Ask for a louder or quieter shot (−60 to +12 dB), mute it, or fade its sound in or out. The two fades together must fit inside the shot. Transitions crossfade the two recordings.
- **Silent by default.** Moving Live Photos and shots at a changed speed play without their own sound, because short or slowed speech and music come out distorted. This also applies to films made earlier. Choose a level for the shot, or ask the chat for its sound, to hear it. It then follows the video speed. Other videos keep their sound.
- **Mix.** Music and the sound of the shots get quieter under the voice.

## Create music

Save a [Google key in Settings](tools.md#music). Without a key, **Set up** opens that card. The chat can write a description and tempo. When the film has a description, a saved key and no track, a notice above the timeline opens Music. A voice-over waiting to be recorded takes priority.

Edit the description or write one from scratch. **Create music** sends the text in the field and the target length to Google with a request for instrumental music. Google gets no other film details, footage, names or transcript. Each click makes one request for $0.10. A safety block costs nothing. Cancelling stops the wait, but Google may still charge. The app stops waiting after five minutes and never retries on its own.

Keep editing while Google works. The app checks the whole MP3 and adds it to the latest version of that film, trimming or repeating it to fit. Undo restores the previous music. Deleting the film discards the result.

## Rules

- Recording and importing files happen on the Mac. Nothing plays while the microphone is on.
- Each change of sound makes a new version. Older versions keep their recordings.
- Changed words are marked and kept, per film and version, until the user applies or discards them. They go along to the next version. Applying them has the same macOS voice say them. The app asks before it closes with changed words or a recording that isn't in the film yet.
- While the microphone is on, the film and the other lines are silent. Leaving the Audio tab ends the recording and saves it.
- When a manual edit changes the film length, the app trims or repeats the music so it still ends with the film.
- The app says when the end of the film cuts a line off, whoever speaks it.
- Each recording keeps what it may be used for (private, non-commercial or anything) and the credit it asks for. A film allows only what its strictest line does. The app reports this before and after an export, and “Show the lines” opens the ones that limit the film, marked on the timeline too. A recording that doesn't say is private.
- A new voice leaves the user's own lines alone. Changing the text of such a line, or removing its recording, lets a voice speak it.
- macOS asks for the microphone when somebody starts recording for the first time, never earlier. The camera and every other permission are refused.

## Limits

- **No separating of voices.** A shot's sound plays whole or not at all. The app can't remove only the speech or only the music from a video.
- **Length and vocals are requests.** Lyria makes tracks of about 45 seconds to five minutes. It can miss the requested duration or include vocals.
- The question before a paid voice and a level meter for the microphone are [drawn](../design/README.md#screens), not built.
- **Films with a macOS voice are for private use.** Apple's licence allows system voices for personal, non-commercial use, so such a film may not be published. For one to publish, speak every line yourself. The user answers for the rights to a file they import.
- **No free offline voice for publishing yet.** Piper has Polish and English voices that would do, but no official build that runs on a Mac without Python. See [AI tools](../ai-tools.md#local-speech).
- The user is responsible for rights to imported music. Lyria tracks carry [Google’s terms](../ai-tools.md#google-lyria-4) and allow professional use. They do not lift restrictions from voices or pictures.
- MiniMax and ElevenLabs speech and ElevenLabs effects are documented but disabled pending account, file and rights checks. Paid ChatGPT Sound has no verified headless file command. See [AI tools](../ai-tools.md).

## Code

[`packages/audio`](../../packages/audio/README.md) with the Swift helper in `native/audio-helper`. Placing is in [`packages/core`](../../packages/core/README.md#voice-over-and-music), the mix in `packages/render/src/rules.ts`.
