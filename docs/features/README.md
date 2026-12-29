# What MagpieCut can do

One page per feature: what the user gets, the rules behind it, its limits and where the code is.

**Working** means a user can do it in the app. **Built** means the package does it and is tested, but the app doesn't offer it yet. **Planned** has an issue.

| Feature                         | State | What it does                                                       |
| ------------------------------- | ----- | ------------------------------------------------------------------ |
| [Footage](footage.md)           | Built | Finds photos, videos and Live Photos in Apple Photos and on disk   |
| [Descriptions](descriptions.md) | Built | AI notes the subject, its position and important text              |
| [Planning](planning.md)         | Built | AI plans shots and framing from the brief and descriptions         |
| [Corrections](corrections.md)   | Built | Changes a film by asking or by hand, and keeps every version       |
| [Sound](sound.md)               | Built | Voice-over by a macOS voice or the user, and music the user picked |
| [Preview](preview.md)           | Built | Previews shots fitted or cropped around the subject                |
| [Export](export.md)             | Built | MP4, and timelines for DaVinci Resolve and Final Cut Pro           |
| [Updates](updates.md)           | Built | Checks for updates and asks before restarting from the app menu    |

Planned: [a ready-made voice for films to publish](https://github.com/alimek/magpiecut/issues/25). Everything left before the first release is in [issue 20](https://github.com/alimek/magpiecut/issues/20).

What each AI tool can make is in [AI tools](../ai-tools.md), the screens are in [Design](../design/README.md).

## Keeping this true

The pull request that changes what a user can do also changes the page and the state here. Describe what the code does now. Plans stay in issues. Details of a package's interface stay in its own README.
