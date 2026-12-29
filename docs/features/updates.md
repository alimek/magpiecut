# Updates

Download MagpieCut from GitHub Releases and drag it into Applications on an Apple silicon Mac. The installed app checks for a newer version at launch and every four hours. Choose **MagpieCut → Check for Updates…** to check now or return to an update you postponed.

## Rules

- The app downloads an available update in the background. The menu command shows the installed version when it is current, or offers to restart with the new version and shows the release notes as text.
- **Later** is the default. Quitting normally leaves the installed version alone. Only **Restart and Install** starts installation.
- Checks wait for a running job, including an export. Starting a job during a download cancels the transfer and schedules another check when the job ends. A ready update can wait. The app checks again that no job is running after confirmation.
- Only signed and notarized versions are published. A release appears once all its files are attached.

## If an update fails

Reconnect if offline. If the app is on the disk image or in a read-only folder, move it to Applications and open that copy. For a damaged download, check again to download a fresh copy. An empty release feed means there is no version to download yet.

## First launch

The app can open local footage without a separate installation of Node, Homebrew or FFmpeg. For AI editing, install and sign in to a supported command-line tool. The desktop process supplies links to the official instructions for [Codex](https://developers.openai.com/codex/cli/), [Claude Code](https://code.claude.com/docs/en/setup) and [Antigravity](https://antigravity.google/docs/getting-started/?app=antigravity&tab=cli). It looks for tools again when the window regains focus.

## Limits

Download progress, the ready notice and the installation guides are available to the interface through the desktop API. The in-window controls are [drawn](../design/README.md#screens) and still to be built. A local update between two self-signed builds preserved a project and its description. The GitHub release and Gatekeeper checks on another Mac remain open in [issue 21](https://github.com/alimek/magpiecut/issues/21).

## Code

[Desktop updates](../../apps/desktop/src/main/updates.ts), [desktop API](../../packages/core/src/desktop-api.ts) and [release checks](../releasing.md).
