# Updates

The app is for Macs with Apple silicon. The user downloads it once from GitHub Releases. After that it looks for a new version when it starts, downloads it and asks whether to restart and install.

## Rules

- Nothing is installed without a yes, also when the app quits.
- Only signed and notarized versions are published, and a release appears once all its files are attached.

## Limits

No version is out yet, so an update from one version to the next hasn't been tried ([issue 21](https://github.com/alimek/magpiecut/issues/21)).

## Code

`apps/desktop/src/main/updates.ts`. How a version is made: [Releasing](../releasing.md).
