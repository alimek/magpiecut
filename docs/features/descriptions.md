# Descriptions

AI looks at the footage the user chose and writes down what is in it. Films are planned from these notes, so the pictures don't have to be sent again.

Each item gets one sentence that tells it apart, details an editor needs (people, place, light, camera movement, flaws) and, for a video, its moments with times, each rated strong, good or skip.

## Rules

- Nothing is described before the user chooses it, and the app says how many items are new.
- The AI tool gets small still frames under neutral names: up to 6 per item, or up to 12 larger ones when quality is high. In the automatic mode larger ones follow only when the tool wasn't sure.
- Automatic mode uses only frames available on this Mac, even for a second look. Only the items approved in the iCloud download dialog may use the network. If no frames are available, the app reports which items need another try.
- A description belongs to the item, not to the film. It is kept and used again in other films, so nothing is paid for twice.
- The picker and film screen show how many items will be sent again. This includes older or unversioned descriptions and, at high quality, descriptions made from previews. Existing notes stay available until replaced.
- New descriptions mark the main subject’s position when there is one and flag writing the viewer needs to read. Older notes still work without these details.
- People are described, never named.
- One item that fails doesn't stop the others.

## Limits

The AI sees frames, not the whole video, and hears nothing. Times of moments are estimates.

## Code

`describeFootage` in [`packages/ai`](../../packages/ai/README.md), the prompt in `packages/ai/src/prompts/describe-footage.ts`. Screen: [3](../design/README.md).
