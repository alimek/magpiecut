<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/logo-dark.svg">
    <img src="docs/brand/logo-light.svg" alt="MagpieCut" width="320">
  </picture>
</h1>

MagpieCut edits a film from your own photos and videos. You pick albums from Apple Photos or files from disk, say what film you want, and AI writes the script, chooses the shots and builds the edit. You get an MP4 and a timeline you can open in DaVinci Resolve.

![A film being edited: script on the left, preview in the middle, the last correction on the right, timeline below](docs/app.jpg)

_MagpieCut with generated sample footage._

**Status: first releases.** The whole path works, from picking footage to a finished film. Expect rough edges, and [report them](https://github.com/alimek/magpiecut/issues).

## Install

You need a Mac with Apple silicon, macOS 15 or later, and at least one of these AI command-line tools, installed and signed in with your own account: [Claude Code](https://code.claude.com/docs/en/setup), [Codex](https://developers.openai.com/codex/cli/) or [Antigravity](https://antigravity.google/docs/getting-started/?app=antigravity&tab=cli).

1. Download the `.dmg` from the [latest release](https://github.com/alimek/magpiecut/releases/latest), open it and drag MagpieCut to Applications.
2. Open MagpieCut. **Settings** shows which AI tools it found and what each one does.

Later versions install from inside the app.

## Make a film

1. Describe the film, then choose **Pick from Photos** or **Add from disk**. macOS asks for access to Photos the first time.
2. Choose **Describe**. The AI looks at small pictures of your footage and writes down what is in them.
3. Choose **Build film**. The first version opens in **Edit**.
4. Say what to change, or edit the timeline yourself. Every change is a new version, so you can always go back. The **Audio** tab adds a voice-over and your music.
5. Choose **Export** for an MP4, a DaVinci Resolve project or both.

[Features](docs/features/README.md) describes each step and its limits.

## What happens to your footage

- Originals stay in Apple Photos or on disk. MagpieCut keeps identifiers, file details, descriptions and edits on your Mac. Preview can make temporary copies. Export copies the items used in the cut. Downloads from iCloud need your approval or an export that shows how many items will download.
- MagpieCut checks installed tools, accounts and available models on startup and when you return to the window. These checks can use the network without sending your footage.
- Before sharing material, MagpieCut asks once per task and tool. The recipients are Anthropic for Claude Code, OpenAI for Codex and Google for Antigravity. A new choice in Settings can ask for permission without starting work.
- **Descriptions** send resized photos or sampled video frames, media type, duration, frame positions and language. A retry can send larger frames. The count includes items to describe again. Antigravity also receives temporary file paths that can contain your Mac username.
- **Planning** sends your request, film settings, the descriptions including text seen in pictures, and each item's type, dimensions, duration and order. MagpieCut leaves out capture dates and favourites. **Corrections** also send your instruction, scene notes, shot labels, framing, timings, titles, narration text and music ideas. Retries may include the last answer and errors.
- **Illustrations** send a picture prompt from the plan, aspect ratio and transparency setting to the approved picture tool. The prompt may contain details from your footage. Codex and Antigravity keep generated images. Antigravity keeps conversations too. Removing MagpieCut's temporary copies does not clear a tool's history or provider records.
- The voice-over is spoken by a macOS voice on your Mac, or by you. **Apple allows its voices only in films you keep private**, so record the lines yourself in a film you want to publish. MagpieCut asks for the microphone only when you start recording, and the recording stays in the film's folder. Music is a file you choose and is copied into the film's folder. **You are responsible for having the rights to use it.**

## Development

You need Node 26 LTS, pnpm and Xcode 26 or newer. [Vite+](https://viteplus.dev) is installed with the other dependencies.

```sh
pnpm install
pnpm ready         # format, lint, types, unused code, tests, build
pnpm check:swift   # the Apple Photos and audio helpers
pnpm desktop       # build and open the app
```

See [CONTRIBUTING.md](CONTRIBUTING.md) before you open a pull request.

## Licence

MagpieCut's own code is [MIT](LICENSE).

It renders with [Remotion](https://remotion.dev) (pinned to `4.0.552`), which is source-available and **not** open source. Under Remotion's licence, it is free for individuals, non-profits, evaluation before commercial use, and for-profit organisations with up to 3 employees; larger for-profit organisations need a paid Company License, and Remotion code may not be copied or modified to sell or sublicense a derivative of Remotion. If you use, fork or build on MagpieCut, check [Remotion's licence](https://remotion.dev/license) for your own case. All Remotion code lives in `packages/render`.
