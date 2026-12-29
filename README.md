<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/logo-dark.svg">
    <img src="docs/brand/logo-light.svg" alt="MagpieCut" width="320">
  </picture>
</h1>

MagpieCut edits a film from your own photos and videos. You pick albums from Apple Photos or files from disk, say what film you want, and AI writes the script, chooses the shots and builds the edit. You get an MP4 and a timeline you can open in DaVinci Resolve.

**Status: early development.** Nothing here is ready to use yet.

![A film being edited: script on the left, preview in the middle, conversation on the right, timeline below](docs/design/5-edit-revised-cut.png)

_Design mock-up with generated pictures._

## What happens to your footage

- Originals stay in Apple Photos or on your disk. MagpieCut stores descriptions and identifiers.
- Only the clips used in a film are copied, into that film's folder on your Mac.
- To describe footage, MagpieCut sends small frames to the AI tool you choose. Nothing is sent before you pick what to describe.
- The voice-over is spoken by a macOS voice on your Mac, or by you. **Apple allows its voices only in films you keep private**, so record the lines yourself in a film you want to publish. MagpieCut asks for the microphone only when you start recording, and the recording stays in the film's folder. Music is a file you choose and is copied into the film's folder. **You are responsible for having the rights to use it.**

What works today is in [docs/features](docs/features/README.md).

## Requirements

- macOS 15 or later
- At least one AI command-line tool, installed and signed in with your own account: Claude Code, Codex or Antigravity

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
