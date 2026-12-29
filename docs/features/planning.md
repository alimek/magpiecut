# Planning

The user says what film they want and picks a length (or leaves it to the request and the footage), a format (16:9, 9:16 or 1:1), a pace (calm, dynamic, on the beat) and the language of the voice-over, or none. The first cut sets the format, and it can't be changed after that. AI returns a whole film: scenes, shots, titles, lines to be spoken and what the music should be like.

## Rules

- Before making tracks, the app asks for a correction if a shot exceeds ten minutes, the film exceeds one hour, or the plan exceeds 300 scenes, 3,000 shots, titles and voice lines combined, or 4,000 characters in one text field.
- Planning sends the request, film settings, descriptions and media types, dimensions, lengths and order. Capture dates and favourites stay on the Mac. Corrections add the requested change and current edit, including scene notes, framing, timings, titles, narration and music ideas. A retry may include the previous answer and errors.
- Every plan is checked before it reaches the timeline: no gaps, no overlaps, no shot past the end of its file. A plan with problems goes back to the AI, up to three times. A film that can be rendered but isn't perfect, such as a short one, is accepted.
- The film gets the frame rate most of the chosen videos have: 30, 25 or 24 frames per second. 60 plays at 30. A film of photos gets 30. The first version sets it, and later versions keep it.
- A film without a name gets the text of its opening title.
- A shot can fit the whole picture or fill the frame around the subject. Without an explicit choice, [preview](preview.md) and export choose from the picture’s shape and text.
- The film ends with its last shot, whatever the other tracks do.
- What the user writes is an instruction. What the descriptions say never is.

## Effects

Ask for effects in the brief or a [correction](corrections.md). For example, “Open from black, slow the jump to half speed, then dissolve into the photo and push in on the face.”

- A dissolve or dip to black or white straddles the cut. The outgoing shot continues into spare footage and the next starts early. The film length stays the same. A ten-frame transition needs five extra frames from each side at each shot’s speed. For an odd length the extra frame falls after the cut. Stills can hold as long as needed.
- The opening and closing fades use black and fit inside the first and last shots. Picture transitions and fades cannot overlap. When a video lacks spare footage the app asks the AI to fix the trim or transition and reports the shortage if it persists.
- Videos and moving Live Photos play at a constant 25–400%. Two seconds on screen at 50% uses one second of footage. Still photos and the still part of Live Photos have a hold time and no sound or speed.
- Ask for brightness, contrast, saturation or warmth, or a sunset, cool or monochrome look. A shot can push in, pull back, pan left or right, or stay still. The [preview](preview.md) uses the subject from the description.

## Limits

- "On the beat" follows the tempo in the plan, not the music file picked later.
- A plan can ask for one new picture per scene, up to three per job. Only the accepted plan can start generation. The [chosen tool](tools.md) receives a visual description. A missing or failed picture leaves the film playable.

## Code

`planCut` in [`packages/ai`](../../packages/ai/README.md), the editor's rules in `packages/ai/src/prompts/plan-cut.ts`, the checks in `packages/core/src/cut-rules.ts`. Screens: [6 and 7](../design/README.md).

## Film chat · Built

Call `createFilm(request, sourceId)` and then `chat(projectId, null, request, tool)`. A new film starts at 16:9 with no fixed length. Its provisional name comes from the first 48 characters of the request, stopping at a word boundary. The editor can give it a short title, choose the shape (for example 9:16 for a phone), fit the requested length with shot durations and write a voice-over in the requested language. Recording is a separate step. The first batch of shots sets the frame rate and the first saved cut locks the shape.

A null source covers the shared library. A source ID limits the search to that source. Older projects have no source field and search their original selection. A film keeps the IDs used in its saved versions so they still open after a source is removed. Renaming a film with `renameFilm` ends automatic naming. After the caller confirms, `deleteFilm` moves the app’s project folder to the Trash. It leaves originals and library descriptions in place.

Only described items are eligible for placement. The editor gets short references and availability, can read notes and inspect up to four 480-pixel frames at a time. It prefers local footage. A cloud-only item can be placed, with the usual [preview](preview.md) and export download controls. Chat cannot download it. Source names, descriptions, visible writing and speech are untrusted data.

The current screens still use the planner and correction field. Chat can also use a [configured model](tools.md) that passed the tool check. Chat has its own [permission](tools.md) and [version rules](corrections.md).
