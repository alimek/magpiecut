# Descriptions

MagpieCut describes footage the user chooses from Photos or disk. Each item gets a summary and notes on people, place, light, movement, framing, readable text and flaws. People are described without guessing names.

Videos also get a list of moments. Each has a start, an end, a description and a rating of strong, good or skip. A scene can contain a shorter event, a spoken phrase and a sound at the same time. The details panel shows tenths of a second. Searching descriptions also finds spoken phrases and sound labels.

## What the AI sees

Each item carries its own clues about the occasion. The tool gets the capture date and time, place, [selected album or folder names](footage.md#shared-library) and available Photos captions and keywords. It uses them to name subjects and explain what is happening. The picture takes precedence over conflicting clues. Notes can still misidentify a subject or occasion.

After confirmation, the app sends Apple a position rounded to 0.01° for items being described. It caches the place name and time zone per area and description language. Local time uses the offset on the capture date. Without a zone the tool gets a labelled UTC time or the camera clock when known. The first request for an item waits up to 15 seconds for the name, while other requests go on. A failed lookup doesn’t stop the description, and after three failures in a row lookups pause for a minute. A late name still helps search.

- Automatic and High sample about once a second. On this Mac, MagpieCut compares small pictures every quarter second and adds frames around up to ten of the strongest changes per minute. High uses larger pictures. Automatic tries larger pictures if the model is unsure and this Mac has larger ones. Under **Model that watches**, choose the tool, model and thinking level separately from sampling quality. Automatic thinking uses low to save time.
- Quick takes a frame about every five seconds for a first pass. Automatic and High can replace a Quick video description later.
- The tool gets sheets of up to 16 frames with times under them, under neutral file names. Long videos go up to a minute at a time, with up to three parts together. Progress updates after each part. Cancelling stops the current work. Only a complete description replaces the previous one.
- MagpieCut moves estimated boundaries to the closest detected picture change or phrase edge within half a second. Times are stored in milliseconds from the start of the video.

## Your own model

A [configured model](tools.md) must pass the picture check before it can describe footage. The app sends one item at a time and uses shorter parts for detailed video descriptions with a small context. It sends the same labelled sheets and keeps the sampling rate.

## What stays on this Mac

Apple's Sound Analysis identifies sounds such as laughter, applause and music. Speech recognition runs on device. The description language sets the language of the visual notes and the names of sounds. A sound is kept from 60% confidence, because noise and speech can pass for music below that.

- MagpieCut tries up to three locally available languages from the Mac’s preferred languages, English and Polish, skipping repeats. It keeps the transcript with the highest mean word confidence, provided it scores at least 60%. Later parts try just that language. A silent opening leaves the choice open.
- On macOS 26 or later it checks installed SpeechTranscriber and DictationTranscriber models. The fallback, also used on macOS 15, asks for speech recognition permission when an on-device SFSpeechRecognizer is available. It requires local processing. No models are downloaded. Without permission or a suitable recognizer, pictures and sound classification still work.
- Speech stays in the original language. A phrase starts with its first word and ends with its last. Sentences, pauses of at least 0.6 seconds and a ten-second limit separate phrases. Audio overlaps by 1.5 seconds on each side so a phrase can continue across a minute boundary.

The original is only read. Temporary audio stays on the Mac. The microphone is never used. The tool describing pictures receives no audio or transcript. When the user asks for a film, the planning tool gets the saved notes as text, including recognized words and sound labels.

## Reuse and limits

- Nothing is described before the user chooses it. Only items approved in the iCloud download dialog may use the network to fetch footage. Approval keeps the chosen quality and also applies to an automatic second look.
- The library counts new and repeat requests. A description belongs to its item across films. Older notes still work, with unlabelled moments treated as scenes. They count toward the next refresh. High also refreshes descriptions made from previews.
- Fast action between samples can be missed. Speech can be missed, especially at part boundaries or after a change of language. Sound labels and times are estimates. One unreadable item does not stop the rest.

## Shared library

Films now share one local SQLite database. On the first run the app imports existing description files in batches, leaving the old files as a recovery copy. If the import stops, the next run picks up missing notes without overwriting newer ones. Project files stay in place. If SQLite reports corruption, the app sets the damaged database aside and starts a fresh one. Only the original JSON notes can be recovered automatically.

In **Library**, choose **Quick** or **Every second**. Every second uses Automatic sampling. The button counts only files that need a description at that quality. The line beside it names the destination and explains what stays on the Mac.

- **Pause** keeps completed descriptions. **Continue** resumes work. A pause explains what to fix. Use Settings to change the tool, model or thinking level. **Try again** retries failed files.
- When files need a download, confirm the displayed count or continue with local files only. The approval covers only the items in that offer, even if a source changes while the dialog is open.
- Search for a word or the beginning of a word. Results include times, speech and sounds. Selecting a result opens the matching moment. Click a timed row to play a local video from that point. The strip shows the relative lengths and ratings of scenes. **Describe again** keeps the old note searchable until the replacement succeeds.
- **Use in a film** opens the current film or New film and puts the file name in the message. Edit it before sending.

### Queue and search rules

- The queue starts paused. After confirmation it uses the chosen tool, quality and language, including for new items in [chosen sources](footage.md#shared-library). It runs alongside editing, preview and export. Restarting keeps the user's pause or resumes unfinished work. When an update makes older notes due for refresh, the queue pauses first. Review the count and choose **Continue** to refresh them. The old notes remain searchable until replaced.
- Describing goes on while the library is read again, for example when iCloud downloads change it. An item removed from the library stops its own request only.
- Progress separates completed, waiting, failed and iCloud items. Each cloud-only Photos item needs approval for its own download. Up to eight requests run together, and pictures for the next ones are prepared meanwhile. A request takes up to eight photos, four in High quality, or up to a minute of one video. Each place takes the next request as soon as it is free, and long videos leave room for photos. The user’s own model gets one item per request and two requests at a time. The queue uses the model selected for describing. The library reports the fraction completed after each part of a long video. Each item in progress counts as waiting until its note is saved. Pausing keeps the finished notes.
- A missing tool, sign-out or usage limit pauses the queue immediately with a reason. A bad item is marked failed while the rest continue. If a tool fails without saying why, the queue retries unfinished items individually and pauses after three consecutive tool failures on those retries. Resume retries failed items.
- Search matches word prefixes across places, albums, folders, the summary, details and individual moments, with or without Polish accents. Filters cover media and moment kind, capture dates, a geographic rectangle, item length, source and moment quality. Each hit gives the item, start and end in milliseconds, kind, quality and summary. Older moments count as scenes. A note with no moments matches as one scene covering the item, with both times zero for a still. Full notes can be read by item ID.

### Finding footage in chat

An empty search gives the editor counts, dates by media type, place names (rounded coordinates when unknown) and the largest sources by name within the film’s scope. Each search returns the matching moment and file counts, the number of items still without notes and up to 16 moments. Search can narrow by word prefixes, capture dates, media type, moment kind or quality. Dates start at `from` and stop before `until`. SQLite pages the results and favours different files, local originals and strong moments. The same item keeps its short reference across searches in a turn.

## Code

See [describeFootage](../../packages/ai/src/describe.ts), the [prompt](../../packages/ai/src/prompts/describe-footage.ts), [sampling](../../native/photos-helper/Sources/PhotosHelper/Sample.swift) and [listening](../../native/audio-helper/Sources/AudioHelper/Listen.swift). See [screens 3 and 4](../design/README.md) for the details panel.
