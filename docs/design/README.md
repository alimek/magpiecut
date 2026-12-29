# Design

The design lives in [Figma](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d). The file is private: ask the owner for access, or work from the pictures here, which show the accepted state.

| Screen                       | Figma                                                                         | Picture                                      | Feature                                     |
| ---------------------------- | ----------------------------------------------------------------------------- | -------------------------------------------- | ------------------------------------------- |
| New film                     | [4:2](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=4-2)       | [1-new-film](1-new-film.png)                 | [Planning](../features/planning.md)         |
| Picking from Photos          | [11:311](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=11-311) | [2-pick-from-photos](2-pick-from-photos.png) | [Footage](../features/footage.md)           |
| Footage and its descriptions | [4:120](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=4-120)   | [3-footage](3-footage.png)                   | [Descriptions](../features/descriptions.md) |
| Editing, first version       | [5:128](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=5-128)   | [4-edit-first-cut](4-edit-first-cut.png)     | [Planning](../features/planning.md)         |
| Editing, after a correction  | [5:348](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=5-348)   | [5-edit-revised-cut](5-edit-revised-cut.png) | [Corrections](../features/corrections.md)   |
| Export                       | [6:828](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=6-828)   | [6-export](6-export.png)                     | [Export](../features/export.md)             |
| Exported                     | [6:1078](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=6-1078) | [7-exported](7-exported.png)                 | [Export](../features/export.md)             |
| Components                   | [2:24](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=2-24)     | [system](system), taken from `packages/ui`   |                                             |

The logo and the app icon are in [docs/brand](../brand/README.md).

Layer names in Figma are Polish. An agent with the Figma tools can read and edit a screen by its node ID.

## Changing the design

1. Before writing code, change the component in Figma, or draw the new one, and build the screen from its instances. Get the owner's yes for a new screen or a new look. Small fixes don't need one.
2. Export the frame at 1x over its picture here, in the pull request that changes the code.
3. A new screen gets a row above.

## Where the app differs on purpose

The screens were drawn before some decisions. In these places follow the decision.

- **Language.** The screens are in Polish. The app starts in English and has both.
- **Voice and music.** The screens name ElevenLabs and Lyria. The first version uses macOS voices and the user's own music file. See [Sound](../features/sound.md).
- **Export folder.** The screens show `~/Filmy`. Exports go to `~/Movies/MagpieCut/<film name>`.
- **Tokens.** Colours, type and spacing come from `packages/ui/src/theme.css`, not from Figma.
