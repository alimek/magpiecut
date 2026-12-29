# What MagpieCut can do

One page per feature: what the user gets, the rules behind it, its limits and where the code is.

**Working** means a user can do it in the app. **Built** means the package does it and is tested, but the app doesn't offer it yet. **Planned** has an issue.

| Feature                         | State   | What it does                                                                                            |
| ------------------------------- | ------- | ------------------------------------------------------------------------------------------------------- |
| [Footage](footage.md)           | Working | Finds photos, videos and Live Photos in Apple Photos and on disk                                        |
| [Descriptions](descriptions.md) | Working | AI notes what is in chosen footage, where the subject is and whether it has text to read                |
| [AI tools](tools.md)            | Working | Chooses a tool for each editing job and adds generated graphics. More choices are built for Settings    |
| [Planning](planning.md)         | Working | AI turns a request and the descriptions into a film                                                     |
| [Corrections](corrections.md)   | Working | Changes a film by asking or by hand, and keeps every version                                            |
| [Sound](sound.md)               | Working | Voice-over by a macOS voice and music the user picked. The user's own voice is built, not on screen yet |
| [Preview](preview.md)           | Working | Plays a cut the way it will be rendered                                                                 |
| [Export](export.md)             | Working | MP4, and timelines for DaVinci Resolve and Final Cut Pro                                                |
| [Updates](updates.md)           | Working | Checks for updates from the app menu and asks before restarting                                         |

Planned: [a ready-made voice for films to publish](https://github.com/alimek/magpiecut/issues/25). Everything left before the first release is in [issue 20](https://github.com/alimek/magpiecut/issues/20).

What each AI tool can make is in [AI tools](../ai-tools.md), the screens are in [Design](../design/README.md).

## Keeping this true

The pull request that changes what a user can do also changes the page and the state here. Describe what the code does now. Plans stay in issues. Details of a package's interface stay in its own README.
