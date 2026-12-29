# Design

The design lives in [Figma](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d). It is built from the same components as the app: change a component there and every screen follows. The file is private: ask the owner for access, or work from the pictures here, which show the accepted state.

| Page                                                                               | What is on it                                                                       |
| ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| [Cover](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=16-875)       | What the file is and how to use it                                                  |
| [Brand](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=50-8022)      | The logo, the app icon, the rules for using them and the social preview             |
| [Foundations](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=16-876) | Colours, type, spacing, sizes, radii and shadows from `packages/ui/src/theme.css`   |
| [Components](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=15-734)  | Every component with its variants. The description of each has the path of its code |
| [Screens](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=16-877)     | The screens and their states, made only of components                               |
| [Archive](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=0-1)        | The first prototype and screens the app no longer has. Don't copy from it           |

The files of the logo and the app icon are in [docs/brand](../brand/README.md). The gallery in [`packages/ui/gallery`](../../packages/ui/gallery) shows the components as the code draws them.

## Screens

| Screen                       | Figma                                                                           | Picture                                      | Feature                                     |
| ---------------------------- | ------------------------------------------------------------------------------- | -------------------------------------------- | ------------------------------------------- |
| New film                     | [36:420](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=36-420)   | [1-new-film](1-new-film.png)                 | [Planning](../features/planning.md)         |
| Picking from Photos          | [36:728](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=36-728)   | [2-pick-from-photos](2-pick-from-photos.png) | [Footage](../features/footage.md)           |
| Footage and its descriptions | [36:3160](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=36-3160) | [3-footage](3-footage.png)                   | [Descriptions](../features/descriptions.md) |
| Editing, first version       | [40:3798](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=40-3798) | [4-edit-first-cut](4-edit-first-cut.png)     | [Planning](../features/planning.md)         |
| Editing, after a correction  | [40:4851](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=40-4851) | [5-edit-revised-cut](5-edit-revised-cut.png) | [Corrections](../features/corrections.md)   |
| Export                       | [40:5525](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=40-5525) | [6-export](6-export.png)                     | [Export](../features/export.md)             |
| Exported                     | [40:6516](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=40-6516) | [7-exported](7-exported.png)                 | [Export](../features/export.md)             |

These states have no picture here:

| State                                                | Figma                                                                             |
| ---------------------------------------------------- | --------------------------------------------------------------------------------- |
| First start, no films                                | [40:6675](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=40-6675)   |
| Access to Photos not given                           | [39:5633](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=39-5633)   |
| Access to Photos limited                             | [39:5683](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=39-5683)   |
| No AI tool found                                     | [39:5733](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=39-5733)   |
| Settings                                             | [39:5833](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=39-5833)   |
| Describing footage, with cancel                      | [39:5883](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=39-5883)   |
| An error                                             | [39:5926](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=39-5926)   |
| Footage only in iCloud, before describing            | [42:7672](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=42-7672)   |
| Footage only in iCloud, while editing                | [40:8231](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=40-8231)   |
| A file can’t be found, while editing                 | [76:22956](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=76-22956) |
| A file can’t be found, in Footage                    | [76:22963](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=76-22963) |
| Export in progress                                   | [40:8921](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=40-8921)   |
| Voice-over and music                                 | [42:7715](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=42-7715)   |
| Voice-over and music, the whole panel                | [42:10113](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=42-10113) |
| A voice line past the end of the film                | [42:7718](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=42-7718)   |
| An update is downloading                             | [57:9985](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=57-9985)   |
| An update is ready, while editing                    | [57:10040](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=57-10040) |
| Updates, every notice                                | [58:10887](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=58-10887) |
| First start, no AI tool                              | [57:10054](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=57-10054) |
| First start, an AI tool found                        | [57:10063](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=57-10063) |
| Settings, no AI tool                                 | [57:10130](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=57-10130) |
| Settings, when a tool can’t do its job               | [58:11462](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=58-11462) |
| Framing, the whole picture shown                     | [57:10072](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=57-10072) |
| Framing, the frame filled by the user                | [57:10086](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=57-10086) |
| Recording your own voice                             | [57:10100](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=57-10100) |
| No access to the microphone                          | [57:10115](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=57-10115) |
| Your own voice, every state of a line                | [58:11070](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=58-11070) |
| The first recording, before macOS asks               | [63:13117](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=63-13117) |
| More for a line                                      | [63:13132](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=63-13132) |
| Choosing a voice                                     | [63:13147](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=63-13147) |
| Choosing a paid voice                                | [63:13162](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=63-13162) |
| Export, a film for private use                       | [63:13177](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=63-13177) |
| Export, a film with a credit                         | [63:13194](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=63-13194) |
| The lines that keep a film private                   | [63:13211](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=63-13211) |
| Exported, a film for private use                     | [63:13226](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=63-13226) |
| Exported, a film with a credit                       | [63:13243](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=63-13243) |
| Settings, choosing a tool                            | [67:21389](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=67-21389) |
| Describing is paused                                 | [67:21457](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=67-21457) |
| Describing is paused, choosing what comes next       | [67:21502](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=67-21502) |
| A correction is paused                               | [67:21547](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=67-21547) |
| The film is ready, a picture was skipped             | [67:21624](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=67-21624) |
| Export, a voice and a picture limit the film         | [67:21701](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=67-21701) |
| Export, a picture keeps the film private             | [67:21722](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=67-21722) |
| What limits the film, on the timeline                | [67:21742](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=67-21742) |
| Editing, the opening title                           | [67:21818](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=67-21818) |
| Words in the film, on bright, busy and dark pictures | [67:26612](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=67-26612) |
| Editing, every notice above the film                 | [67:26847](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=67-26847) |
| Tools, notices and reasons in Polish                 | [67:27023](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=67-27023) |
| Opened outside the app                               | [67:27012](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=67-27012) |
| New film, after the first cut                        | [73:20945](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=73-20945) |
| Editing a 9:16 film                                  | [73:21001](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=73-21001) |
| Editing a 9:16 film, the opening title               | [73:21015](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=73-21015) |
| Editing a 9:16 film, with a notice                   | [73:21058](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=73-21058) |
| Editing a 1:1 film                                   | [73:21044](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=73-21044) |
| Editing in a large window                            | [73:21065](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=73-21065) |
| Editing a 9:16 film in a large window                | [73:21079](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=73-21079) |
| Words in 9:16 and 1:1 films                          | [73:23329](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=73-23329) |
| What stays native in macOS                           | [42:10395](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=42-10395) |

Drawn in the [interface review](https://github.com/alimek/magpiecut/issues/37). Unless a row says otherwise, the app doesn't work this way yet:

| State                                  | Figma                                                                             | What it settles                                                                                                       |
| -------------------------------------- | --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Versions of the film                   | [84:24274](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=84-24274) | A button with the current version opens the list. It replaces one button per version                                  |
| 24 versions in the smallest window     | [84:24295](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=84-24295) | The list scrolls and ends above the correction field, which always stays visible                                      |
| A correction in progress               | [84:24316](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=84-24316) | The user’s words, the time so far and Cancel                                                                          |
| A correction that failed               | [84:24337](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=84-24337) | The words stay, with the reason, Try again and Edit                                                                   |
| Dragging a shot                        | [84:24358](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=84-24358) | A line shows where the shot lands and its neighbours make room. The app has this, except the look of the dragged shot |
| A very short film                      | [84:24379](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=84-24379) | The film fills the width of the timeline. The app has this already                                                    |
| A job running, seen from Edit          | [84:24400](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=84-24400) | The top bar shows a job on every screen except the one that already shows it                                          |
| A job running, seen from Footage       | [84:24421](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=84-24421) | The same, for a correction                                                                                            |
| Your films, with when each was changed | [84:24471](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=84-24471) | Opening a film that has a cut goes to Edit                                                                            |
| Chosen files, open                     | [84:24527](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=84-24527) | The user can take out one file or all. Originals stay where they are                                                  |
| A file taken out                       | [84:24583](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=84-24583) | Undo is in the list                                                                                                   |
| Nothing selected in Photos             | [84:24639](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=84-24639) | The picker can still apply, which removes the source from the film                                                    |
| No tool can describe the footage       | [84:24766](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=84-24766) | The line beside the button says so and has a button that fixes it                                                     |
| Before building the film               | [84:24822](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=84-24822) | One line says which tool gets what and who pays                                                                       |
| Picking from Photos, no access         | [84:24872](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=84-24872) | Open System Settings or Add from disk                                                                                 |
| Picking from Photos, limited access    | [84:24999](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=84-24999) | Only what the user shared, with the same way to share more                                                            |
| Export, a film to share                | [84:25126](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=84-25126) | The film comes first. Resolution follows the footage and the codec is H.264, which plays everywhere                   |
| Export, more options and a project     | [85:36956](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=85-36956) | Codec and resolution are under More options. A project is a second choice, for one app at a time                      |
| Exported, only the film                | [84:25160](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=84-25160) | The finished window lists only what was made. The app has this already                                                |
| Exported, only a project               | [84:25177](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=84-25177) | The same, for Final Cut Pro. The app has this already                                                                 |
| Exported, the film and a project       | [84:25194](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=84-25194) | The same, for both. The app has this already                                                                          |
| Voice-over with changed words          | [84:25211](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=84-25211) | Apply and Discard are on the changed line. The app has this already                                                   |

## Keeping Figma and code in step

- **One piece of work.** A change to a token or a component is made in `packages/ui` and in Figma together. Names, props and values are the same in both.
- **Tokens.** The value in `packages/ui/src/theme.css` is the right one. Each Figma variable carries the name of its token as web code syntax.
- **Main components only.** Change the main component, never a copy on a screen. Don't detach instances or type in a raw colour, radius or text setting.
- **No access to Figma?** Don't guess what is there. Make the change in code, and write in the pull request which component or token changed and its old and new value, so that someone with access can repeat it. For a new screen or a new look, stop and ask the owner first.

## Changing the design

1. Before writing code, change the component in Figma, or draw the new one, and build the screen from its instances. Say "not in code yet" in the description until the code has it. Get the owner's yes for a new screen or a new look. Small fixes don't need one.
2. Export the frame at 1x over its picture here, in the pull request that changes the code.
3. A new screen or component gets a row on this page.

An agent with the Figma tools can read and edit a frame by its node ID.

## Native macOS controls

The menu bar, context menus, open and save panels, confirming a transfer to an AI tool, a paid voice or a destructive action, notifications, progress on the Dock icon and the About window come from macOS. They are listed in [one frame](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=42-10395). Don't draw or build them again.

## Components

From the design system:

| Component              | Figma                                                                             | Code                                                                              |
| ---------------------- | --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Badge                  | [18:26](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=18-26)       | [`badge.tsx`](../../packages/ui/src/components/badge.tsx)                         |
| Banner                 | [29:1219](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=29-1219)   | [`banner.tsx`](../../packages/ui/src/components/banner.tsx)                       |
| CreditLine             | [63:3158](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=63-3158)   | [`credit-line.tsx`](../../packages/ui/src/components/credit-line.tsx)             |
| Button                 | [18:461](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=18-461)     | [`button.tsx`](../../packages/ui/src/components/button.tsx)                       |
| IconButton             | [18:828](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=18-828)     | [`button.tsx`](../../packages/ui/src/components/button.tsx)                       |
| Checkbox               | [20:245](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=20-245)     | [`checkbox.tsx`](../../packages/ui/src/components/checkbox.tsx)                   |
| Conversation           | [28:602](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=28-602)     | [`conversation.tsx`](../../packages/ui/src/components/conversation.tsx)           |
| ConversationMessage    | [28:283](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=28-283)     | [`conversation.tsx`](../../packages/ui/src/components/conversation.tsx)           |
| ConversationChange     | [28:241](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=28-241)     | [`conversation.tsx`](../../packages/ui/src/components/conversation.tsx)           |
| Dialog                 | [23:738](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=23-738)     | [`dialog.tsx`](../../packages/ui/src/components/dialog.tsx)                       |
| DialogBackdrop         | [23:749](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=23-749)     | [`dialog.tsx`](../../packages/ui/src/components/dialog.tsx)                       |
| FilterChips            | [20:311](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=20-311)     | [`filter-chips.tsx`](../../packages/ui/src/components/filter-chips.tsx)           |
| FilterChip             | [20:286](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=20-286)     | [`filter-chips.tsx`](../../packages/ui/src/components/filter-chips.tsx)           |
| Logo mark (`LogoMark`) | [50:8064](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=50-8064)   | [`logo-mark.tsx`](../../packages/ui/src/components/logo-mark.tsx)                 |
| MediaThumbnail         | [28:846](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=28-846)     | [`media-thumbnail.tsx`](../../packages/ui/src/components/media-thumbnail.tsx)     |
| Menu                   | [23:575](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=23-575)     | [`menu.tsx`](../../packages/ui/src/components/menu.tsx)                           |
| MenuItem               | [23:517](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=23-517)     | [`menu.tsx`](../../packages/ui/src/components/menu.tsx)                           |
| MenuGroupLabel         | [23:530](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=23-530)     | [`menu.tsx`](../../packages/ui/src/components/menu.tsx)                           |
| MenuSeparator          | [23:538](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=23-538)     | [`menu.tsx`](../../packages/ui/src/components/menu.tsx)                           |
| FramedPicture          | [56:2480](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=56-2480)   | [`framed-picture.tsx`](../../packages/ui/src/components/framed-picture.tsx)       |
| PanelNotice            | [57:2494](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=57-2494)   | [`panel-notice.tsx`](../../packages/ui/src/components/panel-notice.tsx)           |
| VoiceOption            | [63:3023](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=63-3023)   | [`option-list.tsx`](../../packages/ui/src/components/option-list.tsx)             |
| Progress               | [20:561](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=20-561)     | [`progress.tsx`](../../packages/ui/src/components/progress.tsx)                   |
| ScrollArea             | [23:611](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=23-611)     | [`scroll-area.tsx`](../../packages/ui/src/components/scroll-area.tsx)             |
| Select                 | [57:2605](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=57-2605)   | [`select.tsx`](../../packages/ui/src/components/select.tsx)                       |
| SegmentedControl       | [20:367](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=20-367)     | [`segmented-control.tsx`](../../packages/ui/src/components/segmented-control.tsx) |
| SegmentedControlItem   | [20:336](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=20-336)     | [`segmented-control.tsx`](../../packages/ui/src/components/segmented-control.tsx) |
| SidebarRow             | [20:729](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=20-729)     | [`sidebar-row.tsx`](../../packages/ui/src/components/sidebar-row.tsx)             |
| Tabs                   | [20:447](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=20-447)     | [`tabs.tsx`](../../packages/ui/src/components/tabs.tsx)                           |
| Tab                    | [20:412](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=20-412)     | [`tabs.tsx`](../../packages/ui/src/components/tabs.tsx)                           |
| TextField              | [23:255](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=23-255)     | [`text-field.tsx`](../../packages/ui/src/components/text-field.tsx)               |
| PromptField            | [23:412](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=23-412)     | [`text-field.tsx`](../../packages/ui/src/components/text-field.tsx)               |
| Timeline               | [29:1112](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=29-1112)   | [`timeline.tsx`](../../packages/ui/src/components/timeline.tsx)                   |
| TimelineClip           | [29:744](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=29-744)     | [`timeline.tsx`](../../packages/ui/src/components/timeline.tsx)                   |
| TimelineWaveform       | [29:552](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=29-552)     | [`timeline.tsx`](../../packages/ui/src/components/timeline.tsx)                   |
| TimelineTrackLabel     | [29:787](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=29-787)     | [`timeline.tsx`](../../packages/ui/src/components/timeline.tsx)                   |
| TimelineLane           | [29:809](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=29-809)     | [`timeline.tsx`](../../packages/ui/src/components/timeline.tsx)                   |
| TimelineRuler          | [29:821](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=29-821)     | [`timeline.tsx`](../../packages/ui/src/components/timeline.tsx)                   |
| TimelinePlayhead       | [29:857](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=29-857)     | [`timeline.tsx`](../../packages/ui/src/components/timeline.tsx)                   |
| TimelineInsertion      | [84:17751](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=84-17751) | [`timeline.tsx`](../../packages/ui/src/components/timeline.tsx)                   |
| Toast                  | [23:467](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=23-467)     | [`toast.tsx`](../../packages/ui/src/components/toast.tsx)                         |
| ToolGuideCard          | [55:2651](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=55-2651)   | [`tool-guide.tsx`](../../packages/ui/src/components/tool-guide.tsx)               |
| ToolGuideRow           | [55:2570](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=55-2570)   | [`tool-guide.tsx`](../../packages/ui/src/components/tool-guide.tsx)               |
| ToolJobRow             | [57:3005](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=57-3005)   | [`tool-job-row.tsx`](../../packages/ui/src/components/tool-job-row.tsx)           |
| Tooltip                | [23:480](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=23-480)     | [`tooltip.tsx`](../../packages/ui/src/components/tooltip.tsx)                     |
| UpdateNotice           | [55:2508](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=55-2508)   | [`update-notice.tsx`](../../packages/ui/src/components/update-notice.tsx)         |
| Icons                  | [43:9211](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=43-9211)   | [`icons.tsx`](../../packages/ui/src/icons.tsx)                                    |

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
| SettingsCard    | [33:1443](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=33-1443)   | [`settings-dialog.tsx`](../../apps/desktop/src/renderer/components/settings-dialog.tsx)    |
| SettingRow      | [33:1426](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=33-1426)   | [`settings-dialog.tsx`](../../apps/desktop/src/renderer/components/settings-dialog.tsx)    |
| FilmSidebar     | [32:1016](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=32-1016)   | [`new-film-screen.tsx`](../../apps/desktop/src/renderer/screens/new-film-screen.tsx)       |
| EmptyState      | [32:927](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=32-927)     | [`new-film-screen.tsx`](../../apps/desktop/src/renderer/screens/new-film-screen.tsx)       |
| PageHeading     | [35:2381](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=35-2381)   | [`new-film-screen.tsx`](../../apps/desktop/src/renderer/screens/new-film-screen.tsx)       |
| BriefField      | [32:1037](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=32-1037)   | [`new-film-screen.tsx`](../../apps/desktop/src/renderer/screens/new-film-screen.tsx)       |
| SourceCard      | [32:1136](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=32-1136)   | [`new-film-screen.tsx`](../../apps/desktop/src/renderer/screens/new-film-screen.tsx)       |
| SourceRow       | [32:1086](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=32-1086)   | [`new-film-screen.tsx`](../../apps/desktop/src/renderer/screens/new-film-screen.tsx)       |
| ChoiceGroup     | [32:1152](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=32-1152)   | [`new-film-screen.tsx`](../../apps/desktop/src/renderer/screens/new-film-screen.tsx)       |
| ToolStrip       | [32:1210](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=32-1210)   | [`new-film-screen.tsx`](../../apps/desktop/src/renderer/screens/new-film-screen.tsx)       |
| ToolCell        | [32:1161](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=32-1161)   | [`new-film-screen.tsx`](../../apps/desktop/src/renderer/screens/new-film-screen.tsx)       |
| StepFooter      | [32:1227](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=32-1227)   | [`new-film-screen.tsx`](../../apps/desktop/src/renderer/screens/new-film-screen.tsx)       |
| SectionLabel    | [35:2388](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=35-2388)   | [`pick-photos-dialog.tsx`](../../apps/desktop/src/renderer/screens/pick-photos-dialog.tsx) |
| AlbumHeading    | [33:1492](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=33-1492)   | [`pick-photos-dialog.tsx`](../../apps/desktop/src/renderer/screens/pick-photos-dialog.tsx) |
| PickerFooter    | [35:2446](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=35-2446)   | [`pick-photos-dialog.tsx`](../../apps/desktop/src/renderer/screens/pick-photos-dialog.tsx) |
| FootageCard     | [32:1256](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=32-1256)   | [`footage-screen.tsx`](../../apps/desktop/src/renderer/screens/footage-screen.tsx)         |
| FootageDetails  | [32:1420](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=32-1420)   | [`footage-screen.tsx`](../../apps/desktop/src/renderer/screens/footage-screen.tsx)         |
| MomentRow       | [32:1275](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=32-1275)   | [`footage-screen.tsx`](../../apps/desktop/src/renderer/screens/footage-screen.tsx)         |
| FactRow         | [32:1291](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=32-1291)   | [`footage-screen.tsx`](../../apps/desktop/src/renderer/screens/footage-screen.tsx)         |
| JobProgress     | [32:1344](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=32-1344)   | [`footage-screen.tsx`](../../apps/desktop/src/renderer/screens/footage-screen.tsx)         |
| EditWorkspace   | [34:3893](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=34-3893)   | [`edit-screen.tsx`](../../apps/desktop/src/renderer/screens/edit-screen.tsx)               |
| EditSidebar     | [33:1034](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=33-1034)   | [`edit-screen.tsx`](../../apps/desktop/src/renderer/screens/edit-screen.tsx)               |
| FilmTitle       | [67:17252](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=67-17252) | [`TitleOverlay.tsx`](../../packages/render/src/composition/TitleOverlay.tsx)               |
| VideoPreview    | [56:2545](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=56-2545)   | [`preview-panel.tsx`](../../apps/desktop/src/renderer/screens/edit/preview-panel.tsx)      |
| PlayerBar       | [33:1278](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=33-1278)   | [`preview-panel.tsx`](../../apps/desktop/src/renderer/screens/edit/preview-panel.tsx)      |
| AudioPanel      | [33:1230](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=33-1230)   | [`audio-panel.tsx`](../../apps/desktop/src/renderer/screens/edit/audio-panel.tsx)          |
| VoiceLineCard   | [33:1109](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=33-1109)   | [`voice-line.tsx`](../../apps/desktop/src/renderer/screens/edit/voice-line.tsx)            |
| ShotInspector   | [56:2535](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=56-2535)   | [`shot-inspector.tsx`](../../apps/desktop/src/renderer/screens/edit/shot-inspector.tsx)    |
| VoiceLineSource | [57:2588](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=57-2588)   | [`voice-line.tsx`](../../apps/desktop/src/renderer/screens/edit/voice-line.tsx)            |
| InfoCard        | [33:1120](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=33-1120)   | [`audio-panel.tsx`](../../apps/desktop/src/renderer/screens/edit/audio-panel.tsx)          |
| ExportOption    | [33:1358](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=33-1358)   | [`export-dialog.tsx`](../../apps/desktop/src/renderer/screens/export-dialog.tsx)           |
| TextList        | [33:1369](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=33-1369)   | [`export-dialog.tsx`](../../apps/desktop/src/renderer/screens/export-dialog.tsx)           |
| PathLabel       | [35:2395](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=35-2395)   | [`export-dialog.tsx`](../../apps/desktop/src/renderer/screens/export-dialog.tsx)           |
| FileList        | [33:1400](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=33-1400)   | [`exported-dialog.tsx`](../../apps/desktop/src/renderer/screens/exported-dialog.tsx)       |
| FileRow         | [33:1382](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=33-1382)   | [`exported-dialog.tsx`](../../apps/desktop/src/renderer/screens/exported-dialog.tsx)       |

Drawn first, not in the code yet:

| Component        | Figma                                                                             | For                                                                    | Data or place in code                                                                           |
| ---------------- | --------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| LevelMeter       | [62:2569](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=62-2569)   | How loud the microphone hears the user                                 | `packages/ui`, to add                                                                           |
| ToolOption       | [67:16835](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=67-16835) | One tool in the list for a job: who pays, and why it can’t be used     | [`tools.ts`](../../packages/core/src/tools.ts)                                                  |
| VersionRow       | [82:2712](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=82-2712)   | One version: number, what changed, length, when, and what it came from | [`conversation-panel.tsx`](../../apps/desktop/src/renderer/screens/edit/conversation-panel.tsx) |
| VersionList      | [82:2808](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=82-2808)   | The versions, under the current-version button                         | [`conversation-panel.tsx`](../../apps/desktop/src/renderer/screens/edit/conversation-panel.tsx) |
| CorrectionStatus | [82:2852](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=82-2852)   | A correction in progress or failed                                     | [`conversation-panel.tsx`](../../apps/desktop/src/renderer/screens/edit/conversation-panel.tsx) |
| JobStatus        | [82:2859](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=82-2859)   | The running job, in the top bar                                        | [`top-bar.tsx`](../../apps/desktop/src/renderer/components/top-bar.tsx)                         |
| ToolLine         | [84:2765](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=84-2765)   | Which tool gets what, or why none can                                  | `tool-line.tsx`, to add in the app                                                              |
| SourceFileRow    | [84:2790](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=84-2790)   | One chosen file and its remove button                                  | [`new-film-screen.tsx`](../../apps/desktop/src/renderer/screens/new-film-screen.tsx)            |
| SourceFiles      | [84:2860](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=84-2860)   | The chosen files, closed or open                                       | [`new-film-screen.tsx`](../../apps/desktop/src/renderer/screens/new-film-screen.tsx)            |
| Disclosure       | [84:2875](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=84-2875)   | Shows or hides more options                                            | `packages/ui`, to add                                                                           |
| FolderRow        | [84:2882](https://www.figma.com/design/hOBiYt1U22nvW8BTlJjS9d/?node-id=84-2882)   | Where the export goes, with Change…                                    | [`export-dialog.tsx`](../../apps/desktop/src/renderer/screens/export-dialog.tsx)                |

Five components exist only in Figma: MacWindowButtons and NativeRow stand for what macOS draws, Picture holds sample photos, SheetHeading titles the explaining frames, and MediaGrid is a plain grid of thumbnails.

## Where Figma and the app differ

- **Fonts.** The app uses SF Pro and SF Mono. Figma shows Inter and Geist Mono, so lines can break in other places.
- **Language.** The screens are in English, the app's first language. The app has Polish too.
- **Ahead of the code.** Figma has the first start with the logo, a paid voice with its price, and a level meter for the microphone. It also has a paused job with a choice of what comes next and a notice about a skipped picture. The photo picker runs edge to edge and shows chosen albums one under another. TimelineClip has a look for being dragged, and TopBar, StepFooter and SourceCard have room for the new parts from the interface review. The app doesn't do these yet.
- **Built, but not quite as drawn.** An update notice has its buttons side by side and no red surface when it fails. Under a tool that can't do its job, the reason stands without a box.
