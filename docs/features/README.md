# What MagpieCut can do

One page per feature: what the user gets, the rules behind it, its limits and where the code is.

**Working** means a user can do it in the app. **Built** means the package does it and is tested, but the app doesn't offer it yet. **Planned** has an issue.

| Feature                         | State   | What it does                                                                         |
| ------------------------------- | ------- | ------------------------------------------------------------------------------------ |
| [Footage](footage.md)           | Working | Finds photos, videos and Live Photos and detects replaced files on disk              |
| [Descriptions](descriptions.md) | Working | Finds timed scenes, events, spoken phrases and sounds in selected footage            |
| [AI tools](tools.md)            | Working | Shows progress and asks before continuing a paused job with another tool             |
| [Your model](tools.md)          | Built   | Settings tests your server and lets you pick a model for each job                    |
| [Film chat](corrections.md)     | Built   | Starts with one message, searches the library and saves edits and chat steps         |
| [Planning](planning.md)         | Working | AI plans shots, transitions, speed, colour, movement and sound                       |
| [Corrections](corrections.md)   | Working | Keeps drafts and version history, with Undo, Redo and search                         |
| [Sound](sound.md)               | Working | Voice-over by a macOS voice or the user's own, and music the user picked             |
| [Preview](preview.md)           | Working | Plays the cut with the same effects and mix as the MP4                               |
| [Export](export.md)             | Working | Makes a finished film or a project for another app, in a folder the user picks       |
| [Updates](updates.md)           | Working | Shows update progress and ready notices in the sidebar, and checks from the app menu |
| [Shared library](footage.md)    | Working | Watches sources, describes in the background and finds timed moments across films    |

What still needs a person to check is in [issue 90](https://github.com/alimek/magpiecut/issues/90).

What each AI tool can make is in [AI tools](../ai-tools.md), the screens are in [Design](../design/README.md).

## Keeping this true

The pull request that changes what a user can do also changes the page and the state here. Describe what the code does now. Plans stay in issues. Details of a package's interface stay in its own README.
