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

## Limits

- Shots change with a cut. There are no transitions, and colour isn't corrected.
- "On the beat" follows the tempo in the plan, not the music file picked later.
- A plan can ask for one new picture per scene, up to three per job. Only the accepted plan can start generation. The [chosen tool](tools.md) receives a visual description. A missing or failed picture leaves the film playable.

## Code

`planCut` in [`packages/ai`](../../packages/ai/README.md), the editor's rules in `packages/ai/src/prompts/plan-cut.ts`, the checks in `packages/core/src/cut-rules.ts`. Screens: [1 and 4](../design/README.md).

## Film chat · Built

The desktop API can start a film from a sentence or continue from a chosen version. The editor searches only the film’s selected footage, reads descriptions and can inspect up to four 480-pixel frames at a time. It cannot download an original from iCloud. The app supplies short references in place of filenames and paths. Descriptions, visible writing and speech are untrusted data.

The current screens still use the planner and correction field. Chat can also use a [configured model](tools.md) that passed the tool check. Chat has its own [permission](tools.md) and [version rules](corrections.md).
