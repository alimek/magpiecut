# Corrections

The user asks for a change in plain words ("a shorter beginning and calmer music") or changes shots by hand: insert, move, remove, trim, replace, and resize a scene.

## Rules

- The first cut fixes the film’s aspect ratio. Revisions keep older recordings when their words stay the same. A still can be trimmed from either end. Duplicate cut IDs or version numbers mean the project is damaged. Files with newer fields need a newer app and stay untouched.
- A cut never changes. Every correction makes a new version, from any earlier one, so the user can always go back.
- Ask for “show the whole picture” to fit a shot, or “fill the frame” to crop it. Choosing a shot in the Footage tab offers the same two.
- AI changes only what the instruction needs and says what it changed.
- Changes are found by comparing versions, so the app can mark exactly what is new.
- Titles, pictures and spoken lines follow the shot they start on. Removing the shot removes them.
- A recording stays as long as its text stays. After an AI correction music stays as long as its brief stays, placed to end with the film. When a change by hand alters the length of the film, the app places the music again so both end together.

## Code

`reviseCut` in [`packages/ai`](../../packages/ai/README.md), `editCut` and `diffCuts` in [`packages/core`](../../packages/core/README.md), where every rule is described. Screen: [5](../design/README.md).
