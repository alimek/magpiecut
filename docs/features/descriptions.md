# Descriptions

MagpieCut describes footage the user chooses from Photos or disk. Each item gets a summary and notes on people, place, light, movement, framing, readable text and flaws. People are described without guessing names.

Videos also get a list of moments. Each has a start, an end, a description and a rating of strong, good or skip. A scene can contain a shorter event, a spoken phrase and a sound at the same time. The details panel shows tenths of a second. Searching descriptions also finds spoken phrases and sound labels.

## What the AI sees

- Automatic and High sample about once a second. On this Mac, MagpieCut compares small pictures every quarter second and adds frames around up to ten of the strongest changes per minute. High uses larger pictures. Automatic tries larger local pictures if the model is unsure.
- Quick takes a frame about every five seconds for a first pass. Automatic and High can replace a Quick video description later.
- The tool gets sheets of up to 16 frames with times under them, under neutral file names. Long videos go a minute at a time. Progress updates after each part. Cancelling stops the current work. Only a complete description replaces the previous one.
- MagpieCut moves estimated boundaries to the closest detected picture change or phrase edge within half a second. Times are stored in milliseconds from the start of the video.

## Your own model · Built

A [configured model](tools.md) must pass the picture check before it can describe footage. The app sends one item at a time and uses shorter parts for detailed video descriptions with a small context. It sends the same labelled sheets and keeps the sampling rate.

## What stays on this Mac

Apple's Sound Analysis identifies sounds such as laughter, applause and music. Speech recognition runs on device. The description language only sets the language of the visual notes.

- MagpieCut tries up to three locally available languages from the Mac’s preferred languages, English and Polish, skipping repeats. It keeps the transcript with the highest mean word confidence, provided it scores at least 60%. Later parts try just that language. A silent opening leaves the choice open.
- On macOS 26 or later it checks installed SpeechTranscriber and DictationTranscriber models. The fallback, also used on macOS 15, asks for speech recognition permission when an on-device SFSpeechRecognizer is available. It requires local processing. No models are downloaded. Without permission or a suitable recognizer, pictures and sound classification still work.
- Speech stays in the original language. A phrase starts with its first word and ends with its last. Sentences, pauses of at least 0.6 seconds and a ten-second limit separate phrases. Audio overlaps by 1.5 seconds on each side so a phrase can continue across a minute boundary.

The original is only read. Temporary audio stays on the Mac. The microphone is never used. The tool describing pictures receives no audio or transcript. When the user asks for a film, the planning tool gets the saved notes as text, including recognized words and sound labels.

## Reuse and limits

- Nothing is described before the user chooses it. Only items approved in the iCloud download dialog may use the network to fetch footage.
- The picker and film screen count new and repeat requests. A description belongs to its item across films. Older notes still work, with unlabelled moments treated as scenes. They count toward the next refresh. High also refreshes descriptions made from previews.
- Fast action between samples can be missed. Speech can be missed, especially at part boundaries or after a change of language. Sound labels and times are estimates. One unreadable item does not stop the rest.

## Code

See [describeFootage](../../packages/ai/src/describe.ts), the [prompt](../../packages/ai/src/prompts/describe-footage.ts), [sampling](../../native/photos-helper/Sources/PhotosHelper/Sample.swift) and [listening](../../native/audio-helper/Sources/AudioHelper/Listen.swift). See [screens 3 and 4](../design/README.md) for the details panel.
