# What MagpieCut can do

One page per feature: what the user gets, the rules behind it, its limits and where the code is.

**Working** means a user can do it in the app. **Built** means the package does it and is tested, but the app doesn't offer it yet. **Planned** has an issue.

| Feature                         | State   | What it does                                                                                            |
| ------------------------------- | ------- | ------------------------------------------------------------------------------------------------------- |
| [Footage](footage.md)           | Working | Finds photos, videos and Live Photos and detects replaced files on disk                                 |
| [Descriptions](descriptions.md) | Working | Shows how many items need new or updated descriptions before sending frames                             |
| [AI tools](tools.md)            | Working | Asks separately for each editing job and tool, including generated pictures                             |
| [Planning](planning.md)         | Working | AI turns a request and the descriptions into a film                                                     |
| [Corrections](corrections.md)   | Working | Keeps each version and protects films saved by a newer app                                              |
| [Sound](sound.md)               | Working | Voice-over by a macOS voice and music the user picked. The user's own voice is built, not on screen yet |
| [Preview](preview.md)           | Working | Plays a cut the way it will be rendered                                                                 |
| [Export](export.md)             | Working | Publishes finished MP4 and timeline exports in separate folders                                         |
| [Updates](updates.md)           | Working | Shows update progress and ready notices in the sidebar, and checks from the app menu                    |

Planned: [a ready-made voice for films to publish](https://github.com/alimek/magpiecut/issues/25). Everything left before the first release is in [issue 20](https://github.com/alimek/magpiecut/issues/20).

What each AI tool can make is in [AI tools](../ai-tools.md), the screens are in [Design](../design/README.md).

## Keeping this true

The pull request that changes what a user can do also changes the page and the state here. Describe what the code does now. Plans stay in issues. Details of a package's interface stay in its own README.
