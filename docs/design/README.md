# Design

The design lives in [Figma](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d). It is built from the same components as the app: change a component there and every screen follows. The file is private: ask the owner for access, or work from the pictures here, which show the accepted state.

| Page                                                                               | What is on it                                                                       |
| ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| [Cover](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=16-875)       | What the file is and how to use it                                                  |
| [Brand](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=50-8022)      | The logo, the app icon, the rules for using them and the social preview             |
| [Foundations](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=16-876) | Colours, type, spacing, sizes, radii and shadows from `packages/ui/src/theme.css`   |
| [Components](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=15-734)  | Every component with its variants. The description of each has the path of its code |
| [Screens](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=16-877)     | The screens and their states, made only of components                               |

The files of the logo and the app icon are in [docs/brand](../brand/README.md). The gallery in [`packages/ui/gallery`](../../packages/ui/gallery) shows the components as the code draws them.

## Screens

The owner accepted this design on 2026-12-29. The app has had it since 0.2.0, and the screens in Figma show it as it was built.

| Screen                                | Figma                                                                               | Picture                                                | Feature                                     |
| ------------------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------ | ------------------------------------------- |
| Library, choosing what the AI may use | [111:736](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=111-736)     | [01-library-sources](01-library-sources.png)           | [Footage](../features/footage.md)           |
| Picking an album from Photos          | [36:728](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=36-728)       | [02-pick-from-photos](02-pick-from-photos.png)         | [Footage](../features/footage.md)           |
| Library, being described              | [111:919](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=111-919)     | [03-library-describing](03-library-describing.png)     | [Descriptions](../features/descriptions.md) |
| Library, what happens and when        | [112:443](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=112-443)     | [04-library-moments](04-library-moments.png)           | [Descriptions](../features/descriptions.md) |
| Settings, models and language         | [112:1242](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=112-1242)   | [05-settings](05-settings.png)                         | [Tools](../features/tools.md)               |
| New film, the first message           | [112:1016](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=112-1016)   | [06-new-film](06-new-film.png)                         | [Planning](../features/planning.md)         |
| Film, the AI works and asks           | [113:2191](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=113-2191)   | [07-film-ai-asks](07-film-ai-asks.png)                 | [Planning](../features/planning.md)         |
| Film, a change with effects           | [113:3295](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=113-3295)   | [08-film-changed](08-film-changed.png)                 | [Corrections](../features/corrections.md)   |
| Film, a shot selected                 | [116:36335](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=116-36335) | [09-film-shot-details](09-film-shot-details.png)       | [Corrections](../features/corrections.md)   |
| Film, voice-over and music            | [116:36746](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=116-36746) | [10-film-voice-and-music](10-film-voice-and-music.png) | [Sound](../features/sound.md)               |
| Export                                | [84:25126](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=84-25126)   | [11-export](11-export.png)                             | [Export](../features/export.md)             |
| Exported                              | [40:6516](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=40-6516)     | [12-exported](12-exported.png)                         | [Export](../features/export.md)             |
| Choosing the model in the chat        | [122:12826](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=122-12826) | [13-choosing-a-model](13-choosing-a-model.png)         | [Tools](../features/tools.md)               |
| Settings, the key for music           | [124:13295](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=124-13295) | [14-music-key](14-music-key.png)                       | [Sound](../features/sound.md)               |
| Creating music, every state           | [124:13250](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=124-13250) | [15-creating-music](15-creating-music.png)             | [Sound](../features/sound.md)               |

What was decided:

- **The chat leads.** It has the tall left column. The film and its timeline are beside it and always visible.
- **The library is shared by all films.** The user chooses albums, the whole Photos library, folders or files. The AI describes them once, with times. A film starts with one message and the AI picks from the library.
- **Details open when needed.** Selecting a shot, a voice line or the music opens its details beside the preview. Escape closes them.
- **Models are one part of Settings**, next to the language. One row per job, and the user's own server.
- **A model is chosen in three steps:** the tool, the model, and how hard it thinks. Each list shows only what fits the one before it, and Thinking is left out when the model has no levels. The lists stand side by side in Library and Settings. In the message field one button shows the whole choice and opens them.
- **Music is made from a description** in the sound panel. The plan limit or Google price and what gets sent stand under the button. When both sources work, a Select above the description switches between them. Nothing is sent before the click, also when the chat wrote the description.
- **Rejected:** the chat as a narrow panel beside the old layout, because the chat didn't lead. The film inside the chat with the timeline on demand, because the user couldn't see what the AI was changing.

These states have no picture here:

| State                                                 | Figma                                                                               |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Export in progress                                    | [40:8921](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=40-8921)     |
| Voice-over and music, the whole panel                 | [42:10113](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=42-10113)   |
| Film, the menu, a whole shot panel and a ready script | [118:13652](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=118-13652) |
| Updates, every notice                                 | [58:10887](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=58-10887)   |
| Settings, when a tool can’t do its job                | [58:11462](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=58-11462)   |
| Your own voice, every state of a line                 | [58:11070](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=58-11070)   |
| Choosing a voice                                      | [63:13147](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=63-13147)   |
| Choosing a paid voice                                 | [63:13162](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=63-13162)   |
| Export, a film for private use                        | [63:13177](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=63-13177)   |
| Export, a film with a credit                          | [63:13194](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=63-13194)   |
| Exported, a film for private use                      | [63:13226](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=63-13226)   |
| Exported, a film with a credit                        | [63:13243](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=63-13243)   |
| Export, a voice and a picture limit the film          | [67:21701](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=67-21701)   |
| Export, a picture keeps the film private              | [67:21722](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=67-21722)   |
| Words in the film, on bright, busy and dark pictures  | [67:26612](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=67-26612)   |
| Editing, every notice above the film                  | [67:26847](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=67-26847)   |
| Tools, notices and reasons in Polish                  | [67:27023](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=67-27023)   |
| Opened outside the app                                | [67:27012](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=67-27012)   |
| Words in 9:16 and 1:1 films                           | [73:23329](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=73-23329)   |
| What stays native in macOS                            | [42:10395](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=42-10395)   |

Drawn in the [interface review](https://github.com/alimek/magpiecut/issues/37):

| State                               | Figma                                                                             | What it settles                                                                                  |
| ----------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Picking from Photos, no access      | [84:24872](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=84-24872) | Open System Settings or Add from disk. The app has this                                          |
| Picking from Photos, limited access | [84:24999](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=84-24999) | Only what the user shared, with the same way to share more. The app has this already             |
| Export, more options and a project  | [85:36956](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=85-36956) | Codec and resolution are under More options. A project is a second choice, for one app at a time |
| Export, in Polish                   | [95:30314](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=95-30314) | The Polish texts of the dialog                                                                   |
| Exported, only the film             | [84:25160](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=84-25160) | The finished window lists only what was made. The app has this already                           |
| Exported, only a project            | [84:25177](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=84-25177) | The same, for Final Cut Pro. The app has this already                                            |
| Exported, the film and a project    | [84:25194](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=84-25194) | The same, for both. The app has this already                                                     |

## Keeping Figma and code in step

- **One piece of work.** A change to a token or a component is made in `packages/ui` and in Figma together. Names, props and values are the same in both.
- **Tokens.** The value in `packages/ui/src/theme.css` is the right one. Each Figma variable carries the name of its token as web code syntax.
- **Main components only.** Change the main component, never a copy on a screen. Don't detach instances or type in a raw colour, radius or text setting.
- **No access to Figma?** Don't guess what is there. Make the change in code, and write in the pull request which component or token changed and its old and new value, so that someone with access can repeat it. For a new screen or a new look, stop and ask the owner first.

## Changing the design

1. Before writing code, change the component in Figma, or draw the new one, and build the screen from its instances. Say "not in code yet" in the description until the code has it. Get the owner's yes for a new screen or a new look. Small fixes don't need one.
2. Export the frame at 1x over its picture here, in the pull request that changes the code.
3. A new screen or component gets a row on this page.
4. Draw options on the WIP page. When one is accepted, move it to Screens and Components, and delete the other options and the screens it replaces. The version history of the file keeps them.

An agent with the Figma tools can read and edit a frame by its node ID.

## Native macOS controls

The menu bar, context menus, open and save panels, confirming a transfer to an AI tool, a paid voice or a destructive action, notifications, progress on the Dock icon and the About window come from macOS. They are listed in [one frame](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=42-10395). Don't draw or build them again.

## Components

FilmWorkspace combines the [conversation](../../apps/desktop/src/renderer/screens/film/chat.tsx) with the [preview and timeline](../../apps/desktop/src/renderer/screens/film/stage.tsx).

| Component     | Figma                                                                               | Belongs to |
| ------------- | ----------------------------------------------------------------------------------- | ---------- |
| FilmWorkspace | [116:37297](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=116-37297) | the app    |

From the design system:

[`ChatColumn`](../../packages/ui/src/components/conversation.tsx) combines messages and changes with steps, questions, shots and the message field. The library components take their labels, times and actions from the caller. In Settings, Figma’s ModelJobRow uses SettingRow, or SettingSelectRow for a single list, and OwnModelCard uses ConnectionCard.

| Component              | Figma                                                                               | Code                                                                                    |
| ---------------------- | ----------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Badge                  | [18:26](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=18-26)         | [`badge.tsx`](../../packages/ui/src/components/badge.tsx)                               |
| Banner                 | [29:1219](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=29-1219)     | [`banner.tsx`](../../packages/ui/src/components/banner.tsx)                             |
| CreditLine             | [63:3158](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=63-3158)     | [`credit-line.tsx`](../../packages/ui/src/components/credit-line.tsx)                   |
| Button                 | [18:461](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=18-461)       | [`button.tsx`](../../packages/ui/src/components/button.tsx)                             |
| IconButton             | [18:828](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=18-828)       | [`button.tsx`](../../packages/ui/src/components/button.tsx)                             |
| Checkbox               | [20:245](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=20-245)       | [`checkbox.tsx`](../../packages/ui/src/components/checkbox.tsx)                         |
| ChatStep               | [116:2846](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=116-2846)   | [`chat-step.tsx`](../../packages/ui/src/components/chat-step.tsx)                       |
| ChatShot               | [116:2871](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=116-2871)   | [`chat-shot.tsx`](../../packages/ui/src/components/chat-shot.tsx)                       |
| ChatAnswer             | [116:2896](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=116-2896)   | [`chat-question.tsx`](../../packages/ui/src/components/chat-question.tsx)               |
| MessageField           | [116:2930](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=116-2930)   | [`message-field.tsx`](../../packages/ui/src/components/message-field.tsx)               |
| ModelSteps             | [122:12660](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=122-12660) | [`model-selects.tsx`](../../apps/desktop/src/renderer/components/model-selects.tsx)     |
| ModelPopover           | [122:12672](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=122-12672) | [`model.tsx`](../../apps/desktop/src/renderer/screens/film/model.tsx)                   |
| TextArea               | [124:13164](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=124-13164) | [`text-area.tsx`](../../packages/ui/src/components/text-area.tsx)                       |
| MusicMaker             | [124:13250](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=124-13250) | [`music-maker.tsx`](../../apps/desktop/src/renderer/screens/film/music-maker.tsx)       |
| MusicKeyCard           | [124:13027](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=124-13027) | [`music-key-card.tsx`](../../apps/desktop/src/renderer/components/music-key-card.tsx)   |
| TimelineEffect         | [116:2965](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=116-2965)   | [`timeline-markers.tsx`](../../packages/ui/src/components/timeline-markers.tsx)         |
| TimelineTransition     | [116:2988](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=116-2988)   | [`timeline-markers.tsx`](../../packages/ui/src/components/timeline-markers.tsx)         |
| LibrarySourceRow       | [116:3017](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=116-3017)   | [`library-source-row.tsx`](../../packages/ui/src/components/library-source-row.tsx)     |
| LibraryProgress        | [116:3060](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=116-3060)   | [`library-progress.tsx`](../../packages/ui/src/components/library-progress.tsx)         |
| TimedMoment            | [116:3105](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=116-3105)   | [`timed-moment.tsx`](../../packages/ui/src/components/timed-moment.tsx)                 |
| MomentStrip            | [116:3132](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=116-3132)   | [`timed-moment.tsx`](../../packages/ui/src/components/timed-moment.tsx)                 |
| ConversationMessage    | [28:283](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=28-283)       | [`conversation.tsx`](../../packages/ui/src/components/conversation.tsx)                 |
| ConversationChange     | [28:241](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=28-241)       | [`conversation.tsx`](../../packages/ui/src/components/conversation.tsx)                 |
| Dialog                 | [23:738](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=23-738)       | [`dialog.tsx`](../../packages/ui/src/components/dialog.tsx)                             |
| DialogBackdrop         | [23:749](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=23-749)       | [`dialog.tsx`](../../packages/ui/src/components/dialog.tsx)                             |
| FilterChips            | [20:311](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=20-311)       | [`filter-chips.tsx`](../../packages/ui/src/components/filter-chips.tsx)                 |
| FilterChip             | [20:286](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=20-286)       | [`filter-chips.tsx`](../../packages/ui/src/components/filter-chips.tsx)                 |
| Logo mark (`LogoMark`) | [50:8064](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=50-8064)     | [`logo-mark.tsx`](../../packages/ui/src/components/logo-mark.tsx)                       |
| MediaThumbnail         | [28:846](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=28-846)       | [`media-thumbnail.tsx`](../../packages/ui/src/components/media-thumbnail.tsx)           |
| Menu                   | [23:575](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=23-575)       | [`menu.tsx`](../../packages/ui/src/components/menu.tsx)                                 |
| MenuItem               | [23:517](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=23-517)       | [`menu.tsx`](../../packages/ui/src/components/menu.tsx)                                 |
| MenuGroupLabel         | [23:530](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=23-530)       | [`menu.tsx`](../../packages/ui/src/components/menu.tsx)                                 |
| MenuSeparator          | [23:538](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=23-538)       | [`menu.tsx`](../../packages/ui/src/components/menu.tsx)                                 |
| FramedPicture          | [56:2480](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=56-2480)     | [`framed-picture.tsx`](../../packages/ui/src/components/framed-picture.tsx)             |
| PanelNotice            | [57:2494](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=57-2494)     | [`panel-notice.tsx`](../../packages/ui/src/components/panel-notice.tsx)                 |
| VoiceOption            | [63:3023](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=63-3023)     | [`option-list.tsx`](../../packages/ui/src/components/option-list.tsx)                   |
| Progress               | [20:561](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=20-561)       | [`progress.tsx`](../../packages/ui/src/components/progress.tsx)                         |
| ScrollArea             | [23:611](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=23-611)       | [`scroll-area.tsx`](../../packages/ui/src/components/scroll-area.tsx)                   |
| Select                 | [57:2605](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=57-2605)     | [`select.tsx`](../../packages/ui/src/components/select.tsx)                             |
| SegmentedControl       | [20:367](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=20-367)       | [`segmented-control.tsx`](../../packages/ui/src/components/segmented-control.tsx)       |
| SegmentedControlItem   | [20:336](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=20-336)       | [`segmented-control.tsx`](../../packages/ui/src/components/segmented-control.tsx)       |
| SidebarRow             | [20:729](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=20-729)       | [`sidebar-row.tsx`](../../packages/ui/src/components/sidebar-row.tsx)                   |
| Tabs                   | [20:447](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=20-447)       | [`tabs.tsx`](../../packages/ui/src/components/tabs.tsx)                                 |
| Tab                    | [20:412](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=20-412)       | [`tabs.tsx`](../../packages/ui/src/components/tabs.tsx)                                 |
| TextField              | [23:255](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=23-255)       | [`text-field.tsx`](../../packages/ui/src/components/text-field.tsx)                     |
| Timeline               | [29:1112](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=29-1112)     | [`timeline.tsx`](../../packages/ui/src/components/timeline.tsx)                         |
| TimelineClip           | [29:744](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=29-744)       | [`timeline.tsx`](../../packages/ui/src/components/timeline.tsx)                         |
| TimelineWaveform       | [29:552](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=29-552)       | [`timeline.tsx`](../../packages/ui/src/components/timeline.tsx)                         |
| TimelineTrackLabel     | [29:787](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=29-787)       | [`timeline.tsx`](../../packages/ui/src/components/timeline.tsx)                         |
| TimelineLane           | [29:809](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=29-809)       | [`timeline.tsx`](../../packages/ui/src/components/timeline.tsx)                         |
| TimelineRuler          | [29:821](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=29-821)       | [`timeline.tsx`](../../packages/ui/src/components/timeline.tsx)                         |
| TimelinePlayhead       | [29:857](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=29-857)       | [`timeline.tsx`](../../packages/ui/src/components/timeline.tsx)                         |
| TimelineInsertion      | [84:17751](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=84-17751)   | [`timeline.tsx`](../../packages/ui/src/components/timeline.tsx)                         |
| Toast                  | [23:467](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=23-467)       | [`toast.tsx`](../../packages/ui/src/components/toast.tsx)                               |
| ToolGuideCard          | [55:2651](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=55-2651)     | [`tool-guide.tsx`](../../packages/ui/src/components/tool-guide.tsx)                     |
| ToolGuideRow           | [55:2570](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=55-2570)     | [`tool-guide.tsx`](../../packages/ui/src/components/tool-guide.tsx)                     |
| SettingSelectRow       | [122:12727](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=122-12727) | [`setting-select-row.tsx`](../../packages/ui/src/components/setting-select-row.tsx)     |
| ConnectionCard         | [116:3198](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=116-3198)   | [`connection-card.tsx`](../../packages/ui/src/components/connection-card.tsx)           |
| Disclosure             | [84:2875](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=84-2875)     | [`disclosure.tsx`](../../packages/ui/src/components/disclosure.tsx)                     |
| VersionRow             | [82:2712](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=82-2712)     | [`history-picker.tsx`](../../packages/ui/src/components/history-picker.tsx)             |
| VersionList            | [82:2808](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=82-2808)     | [`history-picker.tsx`](../../packages/ui/src/components/history-picker.tsx)             |
| JobStatus              | [82:2859](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=82-2859)     | [`job-status.tsx`](../../packages/ui/src/components/job-status.tsx)                     |
| ToolOption             | [93:32456](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=93-32456)   | [`tool-option.tsx`](../../packages/ui/src/components/tool-option.tsx)                   |
| ToolMenuOption         | [67:16835](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=67-16835)   | [`settings-dialog.tsx`](../../apps/desktop/src/renderer/components/settings-dialog.tsx) |
| Tooltip                | [23:480](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=23-480)       | [`tooltip.tsx`](../../packages/ui/src/components/tooltip.tsx)                           |
| UpdateNotice           | [55:2508](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=55-2508)     | [`update-notice.tsx`](../../packages/ui/src/components/update-notice.tsx)               |
| Icons                  | [43:9211](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=43-9211)     | [`icons.tsx`](../../packages/ui/src/icons.tsx)                                          |

The logo, on the Brand page:

| Component      | Figma                                                                           | Files                                                                                                        |
| -------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Logo           | [50:8083](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=50-8083) | [`logo-light.svg`](../brand/logo-light.svg), [`logo-dark.svg`](../brand/logo-dark.svg)                       |
| App icon       | [50:8092](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=50-8092) | [`icon.svg`](../../apps/desktop/build/icon.svg), [`icon-small.svg`](../../apps/desktop/build/icon-small.svg) |
| Social preview | [51:259](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=51-259)   | [`social-preview.png`](../brand/social-preview.png)                                                          |

From the app's screens:

| Component       | Figma                                                                             | Code                                                                                       |
| --------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| TopBar          | [32:858](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=32-858)     | [`top-bar.tsx`](../../apps/desktop/src/renderer/components/top-bar.tsx)                    |
| FolderRow       | [84:2882](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=84-2882)   | [`export-dialog.tsx`](../../apps/desktop/src/renderer/screens/export-dialog.tsx)           |
| ToolLine        | [84:2765](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=84-2765)   | [`tool-line.tsx`](../../apps/desktop/src/renderer/components/tool-line.tsx)                |
| FilmSidebar     | [32:1016](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=32-1016)   | [`new-film.tsx`](../../apps/desktop/src/renderer/screens/film/new-film.tsx)                |
| SectionLabel    | [35:2388](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=35-2388)   | [`pick-photos-dialog.tsx`](../../apps/desktop/src/renderer/screens/pick-photos-dialog.tsx) |
| AlbumHeading    | [33:1492](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=33-1492)   | [`pick-photos-dialog.tsx`](../../apps/desktop/src/renderer/screens/pick-photos-dialog.tsx) |
| PickerFooter    | [35:2446](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=35-2446)   | [`pick-photos-dialog.tsx`](../../apps/desktop/src/renderer/screens/pick-photos-dialog.tsx) |
| FilmTitle       | [67:17252](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=67-17252) | [`TitleOverlay.tsx`](../../packages/render/src/composition/TitleOverlay.tsx)               |
| VideoPreview    | [56:2545](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=56-2545)   | [`preview-panel.tsx`](../../apps/desktop/src/renderer/screens/film/preview-panel.tsx)      |
| PlayerBar       | [33:1278](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=33-1278)   | [`preview-panel.tsx`](../../apps/desktop/src/renderer/screens/film/preview-panel.tsx)      |
| AudioPanel      | [33:1230](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=33-1230)   | [`audio-panel.tsx`](../../apps/desktop/src/renderer/screens/film/audio-panel.tsx)          |
| VoiceLineCard   | [33:1109](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=33-1109)   | [`voice-line.tsx`](../../apps/desktop/src/renderer/screens/film/voice-line.tsx)            |
| ShotInspector   | [56:2535](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=56-2535)   | [`shot-inspector.tsx`](../../apps/desktop/src/renderer/screens/film/shot-inspector.tsx)    |
| VoiceLineSource | [57:2588](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=57-2588)   | [`voice-line.tsx`](../../apps/desktop/src/renderer/screens/film/voice-line.tsx)            |
| InfoCard        | [33:1120](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=33-1120)   | [`audio-panel.tsx`](../../apps/desktop/src/renderer/screens/film/audio-panel.tsx)          |
| ExportOption    | [33:1358](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=33-1358)   | [`export-dialog.tsx`](../../apps/desktop/src/renderer/screens/export-dialog.tsx)           |
| TextList        | [33:1369](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=33-1369)   | [`export-dialog.tsx`](../../apps/desktop/src/renderer/screens/export-dialog.tsx)           |
| PathLabel       | [35:2395](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=35-2395)   | [`export-dialog.tsx`](../../apps/desktop/src/renderer/screens/export-dialog.tsx)           |
| FileList        | [33:1400](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=33-1400)   | [`exported-dialog.tsx`](../../apps/desktop/src/renderer/screens/exported-dialog.tsx)       |
| FileRow         | [33:1382](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=33-1382)   | [`exported-dialog.tsx`](../../apps/desktop/src/renderer/screens/exported-dialog.tsx)       |

Drawn first, not in the code yet:

| Component  | Figma                                                                           | For                                    | Data or place in code |
| ---------- | ------------------------------------------------------------------------------- | -------------------------------------- | --------------------- |
| LevelMeter | [62:2569](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=62-2569) | How loud the microphone hears the user | `packages/ui`, to add |

Five components exist only in Figma: MacWindowButtons and NativeRow stand for what macOS draws, Picture holds sample photos, SheetHeading titles the explaining frames, and MediaGrid is a plain grid of thumbnails.

## Where Figma and the app differ

- **Music.** The app also offers ChatGPT through Codex. The source picker, plan and setup text, separate permission and Sound failures are ahead of the frames.
- **Film.** Track labels open the controls for empty tracks, including artwork and footage search. Figma shows them as plain labels.
- **Fonts.** The app uses SF Pro and SF Mono. Figma shows Inter and Geist Mono, so lines can break in other places.
- **Language.** The screens are in English, the app's first language. The app has Polish too.
- **Ahead of the code.** Figma has a paid voice with its price, and a level meter for the microphone. TimelineClip has a look for being dragged. The app doesn't do these yet.
- **Built, but not quite as drawn.** An update notice has its buttons side by side and no red surface when it fails. Under a tool that can't do its job, the reason stands without a box.
