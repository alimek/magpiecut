# Updates

Download MagpieCut from GitHub Releases and drag it into Applications on an Apple silicon Mac. The installed app checks for a newer version at launch and every four hours. In **Settings**, choose **Check for Updates** next to the installed version. The footer shows whether the app is current, the download percentage or a reason the check failed. When a download is ready, choose **Restart and Install** there, even after choosing **Later** in the sidebar. You can also use **MagpieCut → Check for Updates…**.

## Rules

- The app downloads an available update in the background and shows progress, the ready notice (with plain-text release notes, **Restart and Install**, and **Later**), and update failures at the bottom of the left sidebar. The menu command shows the installed version when it is current, or offers to restart with the new version in a native dialog.
- A check in the background that fails because of the network stays quiet. The card appears when the user has to move the app, when a download is damaged, or after **Try again**.
- **Later** hides the sidebar card until the next launch or a newer version, and is the default in the native dialog. Quitting normally leaves the installed version alone. Clicking **Restart and Install** in Settings or the card installs immediately without asking a second time in a system window; the menu item keeps its native question.
- Checks wait for a running job, including an export. Starting a job during a download cancels the transfer and schedules another check when the job ends. A ready update waits while a job is running; **Restart and Install** stays disabled until the job finishes, and the main process refuses to install while busy.
- Only signed and notarized versions are published. A release appears once all its files are attached.

## If an update fails

Reconnect if offline. If the app is on the disk image or in a read-only folder, move it to Applications and open that copy. For a damaged download, check again to download a fresh copy. An empty release feed means there is no version to download yet.

## First launch

The app can open local footage without a separate installation of Node, Homebrew or FFmpeg. For AI editing, install and sign in to a supported command-line tool. When no AI tool is found, the first-start screen lists Claude Code, Codex and Antigravity with what each does and an **Install guide** button that opens the official page from an allow-list in the desktop process. **Your model** opens Settings. It looks for tools again when the window regains focus.

## Limits

The update from 0.1.0 to 0.1.1, both downloaded from GitHub, kept a film and the access to Photos. Gatekeeper accepted both. This was on the Mac that builds the app, not on a second one.

## Code

[Desktop updates](../../apps/desktop/src/main/updates.ts), [desktop API](../../packages/core/src/desktop-api.ts) and [release checks](../releasing.md).
