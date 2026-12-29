# Making a film

Open **Film** and choose **New film**. Write one message or choose an example to put it in the field. Ask for the length, pace, voice language and shape you want. Open the model button to choose the tool, model and optional thinking level. This choice also applies to chat. Choose either the whole library or one source. The count below the message shows how many files are ready. If none are ready, open **Library** to add and describe footage.

Sending opens the film with the conversation on the left. Searches show the number of matching moments and files. The editor can read descriptions, inspect frames, show shots or ask a question. Pick an answer, choose **You decide** or write back. The preview and timeline appear with the first saved version. A question or a change to the name alone leaves them empty.

## Rules

- The editor submits changes in batches. The app checks each batch for gaps, overlaps and shots past the end of their files before accepting it.
- The film gets the frame rate most of the chosen videos have: 30, 25 or 24 frames per second. 60 plays at 30. A film of photos gets 30. The first version sets it, and later versions keep it.
- A shot can fit the whole picture or fill the frame around the subject. Without an explicit choice, [preview](preview.md) and export choose from the picture’s shape and text.
- The film ends with its last shot, whatever the other tracks do.
- What the user writes is an instruction. What the descriptions say never is.

## Effects

Ask for effects in the first message or a [correction](corrections.md). For example, “Open from black, slow the jump to half speed, then dissolve into the photo and push in on the face.”

- A dissolve or dip to black or white straddles the cut. The outgoing shot continues into spare footage and the next starts early. The film length stays the same. A ten-frame transition needs five extra frames from each side at each shot’s speed. For an odd length the extra frame falls after the cut. Stills can hold as long as needed.
- The opening and closing fades use black and fit inside the first and last shots. Picture transitions and fades cannot overlap. When a video lacks spare footage the app asks the AI to fix the trim or transition and reports the shortage if it persists.
- Videos and moving Live Photos play at a constant 25–400%. Two seconds on screen at 50% uses one second of footage. Still photos and the still part of Live Photos have a hold time and no sound or speed.
- The editor is told that a moving Live Photo lasts about 1.5 to 3 seconds and plans on the first 1.5.
- Ask for brightness, contrast, saturation or warmth, or a sunset, cool or monochrome look. A shot can push in, pull back, pan left or right, or stay still. The [preview](preview.md) uses the subject from the description.

## Limits

- "On the beat" follows the tempo in the plan, not the music file picked later.
- Select **Graphics** on the timeline to describe an overlay for the selected shot or the shot at the playhead. The chosen tool makes one picture. A failed request leaves the film playable and offers a retry.

## Film chat

Call `createFilm(request, sourceId)` and then `chat(projectId, null, request, tool)`. A new film starts at 16:9 with no fixed length. Its provisional name comes from the first 48 characters of the request, stopping at a word boundary. The editor can give it a short title, choose the shape (for example 9:16 for a phone), fit the requested length with shot durations and write a voice-over in the requested language. Recording is a separate step. The first batch of shots sets the frame rate and the first saved cut locks the shape.

A null source covers the shared library. A source ID limits the search to that source. Older projects have no source field and search their original selection. A film keeps the IDs used in its saved versions so they still open after a source is removed. Renaming a film with `renameFilm` ends automatic naming. After the caller confirms, `deleteFilm` moves the app’s project folder to the Trash. It leaves originals and library descriptions in place.

Only described items are eligible for placement. The editor gets short references and availability, can read notes and inspect up to four 480-pixel frames at a time. It prefers local footage. A cloud-only item can be placed, with the usual [preview](preview.md) and export download controls. Chat cannot download it. Source names, descriptions, visible writing and speech are untrusted data.

Chat can also use a [configured model](tools.md) that passed the tool check. Chat has its own [permission](tools.md) and [version rules](corrections.md).

See [New film](../../apps/desktop/src/renderer/screens/film/new-film.tsx), the [editor](../../packages/ai/src/chat/turn.ts) and [screens 6 and 7](../design/README.md).
