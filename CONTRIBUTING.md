# Contributing

1. Pick or open an issue, so two people don't build the same thing.
2. Run `pnpm install`. It also installs a pre-commit hook that formats and lints what you changed.
3. Run `pnpm ready` before you push, and `pnpm check:swift` if you changed `native/`.
4. Give the pull request a [conventional](https://www.conventionalcommits.org) title, such as `feat: read albums from Apple Photos`. Pull requests are squashed, and the title decides the next version and its changelog entry.

[AGENTS.md](AGENTS.md) describes the code layout and rules. They apply to people as well as coding agents.

## Private data

This repository is public. Never commit real photos, videos, album names, library contents, local paths, account details, keys or certificates. Test data is written by hand and made up.

## Remotion

`packages/render` uses Remotion, which has its own licence. Check that you qualify before you work on that package.
