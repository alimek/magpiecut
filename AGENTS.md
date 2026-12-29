# MagpieCut

A macOS desktop app that edits films from the user's own footage with AI.

## Layout

- `packages/core`: the domain and the contracts every other package uses. Pure: no file, network, process or Electron access.
- `packages/photos`: lists, previews and copies media from Apple Photos and disk. Talks to `native/photos-helper`, a Swift command-line tool built on PhotoKit.
- `packages/ai`: describes footage and plans cuts by running the user's installed AI command-line tools.
- `packages/audio`: records the voice-over and adds the user's music. Talks to `native/audio-helper`, a Swift command-line tool built on AVFoundation.
- `packages/fcpxml`: writes a cut as a timeline for DaVinci Resolve and Final Cut Pro.
- `packages/render`: previews and renders a cut. The only package that may import Remotion.
- `packages/ui`: our design system: tokens and React components built on [UI SDK](https://ui-sdk.dev). Knows nothing about films and imports no other package.
- `apps/desktop`: Electron. `main` runs the packages, `preload` exposes `DesktopApi`, `renderer` is the React interface.
- `docs/features`: what the app can do today, one page per feature with its state, rules and limits.
- `docs/design`: the accepted screens and the Figma file they come from. The interface follows them; its first language is English, then Polish.

Packages depend on `core` at most, never on each other. `apps/desktop` joins them.

## Docs

- Read the feature's page before you change or answer questions about what the app does. Start from [the list](docs/features/README.md).
- A pull request that changes what a user can do updates that page and its state in the list.
- Before you change a screen, read [how the design is kept](docs/design/README.md). It links each screen to its Figma frame.
- [AI tools](docs/ai-tools.md) says what Claude Code, Codex, Antigravity and others can make from the command line.

## Commands

- `pnpm ready`: everything CI checks for TypeScript
- `pnpm check:swift`: format check and build of the Swift helpers
- `pnpm vp check --fix`: format and fix
- `pnpm vp run --filter @magpiecut/core test`: one package's tests
- `pnpm desktop`: build and open the app
- `pnpm e2e`: build the app, run the end-to-end tests in `e2e/` and save pictures of the screens in `.e2e/screens`

Dependency versions live in the catalog in `pnpm-workspace.yaml`.
Keep dependencies on their newest compatible versions. Check with `pnpm outdated -r` and `pnpm view <package> dist-tags` for beta pins.

## Domain rules

- Positions on the timeline are whole frames at the film's frame rate. Positions inside a source file are milliseconds.
- A cut never changes. Each correction creates a new version, so the user can always go back.
- The app stores descriptions and identifiers. Originals stay where they are; only clips used in a film are copied into its project folder.
- Nothing is described, uploaded or downloaded from iCloud before the user has chosen it.

## Code

- Use Effect for work that can fail, be cancelled or hold a resource: processes, files, the Photos helper. Expected failures are typed errors. The interface and pure functions don't need it.
- Decode everything from outside (AI output, the Swift helper, files, IPC) with an Effect `Schema`.
- Start processes with an argument list, never through a shell. Footage names and descriptions are untrusted text.
- The renderer has no Node access. It uses `DesktopApi` only.
- Fix lint findings in the code. Turning a rule off needs a reason in a comment.

## Interface

- Design comes first: a new screen or component is drawn in Figma from our components, then built. A change to a token or a component is made in `packages/ui` and in Figma in the same piece of work. See `docs/design/README.md`.
- Use the native macOS control where people expect the system's own: the menu bar and its shortcuts, context menus, open and save panels, confirming something destructive, notifications, progress on the Dock icon, the About window. Everything inside the window that shows films, footage or edits comes from our design system.
- Screens are built from `packages/ui`. When a screen needs a control that isn't there, add it to the design system first.
- Behaviour (focus, keyboard, selection, dragging, popups) comes from UI SDK. Compose its behaviours before writing your own. It is in beta, so versions are pinned and only `packages/ui` imports it.
- Read its docs before using it: [React](https://ui-sdk.dev/docs/react/llms.txt), [building a component](https://ui-sdk.dev/docs/core/llms.txt), [guides](https://ui-sdk.dev/docs/guides/llms.txt). The core file is large, so search it.
- Styling is Tailwind CSS only. Tokens live in `packages/ui/src/theme.css`, which is the only CSS file in the repository. No other CSS files, no component CSS classes, and no arbitrary values (such as `w-[37px]` or `bg-[#181818]`) — only runtime-computed positions (timeline, virtual grid) may use inline styles or CSS variables.
- Everything works with the keyboard and VoiceOver, and respects reduced motion.

## Tests

Vitest tests cover business rules only: what makes a cut valid, how an edit changes it, how time converts, what gets chosen for description. Don't test wiring, rendering, configuration, library behaviour or mocks.

A new end-to-end test needs a path that breaks the product and that nothing else covers. Anything a unit test can check stays a unit test. Steps are exact: no AI model, no keys, no Apple Photos, only made-up footage. A new screen gets a line in the list in `e2e/start.e2e.ts`, not a test. `e2e/made-up` holds what the tests run on: footage, AI tools and a Photos helper.

## Public repository

Never commit real footage, album names, library contents, absolute local paths, account or team identifiers, keys or certificates. Test data is made up.

## Pull requests

One issue per pull request. The title follows Conventional Commits (`feat:`, `fix:`, `chore:`), because release-please builds versions and the changelog from it. Never edit `CHANGELOG.md` or versions by hand.
