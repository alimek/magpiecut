# Releasing MagpieCut for Apple silicon

## What runs

Squash feature and fix pull requests into `main` with Conventional Commits titles.
The Release workflow uses release-please to maintain a version pull request,
including the desktop version and changelog. It dispatches CI for that pull
request because GitHub suppresses pull request events from `GITHUB_TOKEN`.
Review the versions and notes. If the pull request says that workflows are
waiting for approval, approve them. Wait for CI and merge the version pull request.

In that same run, release-please creates a **draft** and its tag. The tag is
public immediately so subsequent runs can find the previous version, as described
in the [manifest options](https://github.com/googleapis/release-please/blob/v17.13.1/docs/manifest-releaser.md).
If any secret below is absent, the run posts a notice and skips packaging.
Leave that draft unpublished. Add the secrets before merging the next version
pull request. Adding secrets alone does not resume a skipped run.

With all five secrets, a macOS runner checks out the released commit, builds the
Swift helpers and desktop app, signs them with Developer ID, and submits the app
to Apple. It verifies the signature and stapled ticket before uploading the DMG,
ZIP, both blockmaps and `latest-mac.yml`. Only then does it publish the draft.
If packaging fails, correct the credentials and use **Re-run failed jobs** on
that run to retry the package job against the same draft. For a code fix,
merge the fix and ship a new version. Never publish an incomplete draft.

## One-time owner setup

Use an active Apple Developer Program membership with current agreements.
In GitHub open **Settings → Secrets and variables → Actions → New repository secret**.
Repeat for each name below. Keep all files outside the checkout. The commands
copy a value to the clipboard. Paste it directly into GitHub, then clear the
clipboard with `pbcopy < /dev/null`. Base64 offers no protection.

The certificate and the key belong to the Apple team, not to one app. If the
team already ships another app outside the App Store, use the same five values
and skip the two sections below. GitHub never shows a stored secret again, so
you need the original files and the export password. Apple limits how many
Developer ID certificates a team can have.

### Signing certificate

1. On the Mac that will hold the private key, open Keychain Access. Choose
   **Keychain Access → Certificate Assistant → Request a Certificate From a
   Certificate Authority**. Enter your email and common name, leave CA Email
   blank, select **Saved to disk** and save the request.
2. As Account Holder, open [Certificates](https://developer.apple.com/account/resources/certificates/list),
   click **+**, choose **Developer ID Application** under Software and continue.
   Choose the G2 intermediate if prompted. Upload the request, continue,
   download the certificate and double-click it on the same Mac.
3. In Keychain Access open **login → My Certificates**. Expand the Developer ID
   Application entry and confirm its private key is present. Select the entry
   and its key, choose **File → Export Items**, select Personal Information
   Exchange (.p12), save as `MagpieCut.p12` and set a strong export password.
   Store that password in your password manager. Approve the export locally.
4. In Terminal, from the folder containing the export, run
   `base64 -i MagpieCut.p12 | pbcopy`. Paste into **CSC_LINK**.
   Save the exact export password as **CSC_KEY_PASSWORD**.

See [Apple’s Developer ID instructions](https://developer.apple.com/help/account/certificates/create-developer-id-certificates/)
and [electron-builder’s signing guide](https://github.com/electron-userland/electron-builder/blob/electron-builder%4026.18.0/website/docs/features/code-signing/code-signing-mac.md).

### Notarization key

1. For the same team, open [App Store Connect](https://appstoreconnect.apple.com/)
   and select **Users and Access → Integrations → App Store Connect API**.
   If necessary, the Account Holder selects **Request Access**, accepts the
   terms and waits for approval.
2. As Account Holder or Admin, open **Team Keys**, choose **Generate API Key**
   or **+**, name it MagpieCut notarization, select **Developer** access and
   generate it. Team keys cover all apps on the team. This workflow requires
   a team key with an issuer ID.
3. Copy the new row’s Key ID into **APPLE_API_KEY_ID** and the Issuer ID above
   the table into **APPLE_API_ISSUER**.
4. Download the private key immediately. [Apple permits one download](https://developer.apple.com/help/app-store-connect/get-started/app-store-connect-api/).
   Store it securely, rename the downloaded file to `notary.p8`, then run
   `pbcopy < notary.p8` in its folder. Paste the whole text into **APPLE_API_KEY**.
   The runner writes it to a temporary file and removes it on exit.

GitHub supplies the workflow token. No personal token or Apple login goes into the app.

## Checks

On an Apple silicon Mac with Xcode and the repository's Node and pnpm versions,
run `pnpm install --frozen-lockfile` and `pnpm --filter @magpiecut/desktop package`.
Open `apps/desktop/release/mac-arm64/MagpieCut.app`. Local and pull request
builds use an ad hoc signature after changing Electron fuses and need no
signing credentials. Distribute only the release build.

For the first public release, download the DMG on another Mac running macOS
15 or later, drag MagpieCut into Applications, open it and verify Gatekeeper
accepts it. With a newer release available, launch the older installed version.
Create a project with a description. Choose **MagpieCut → Check for Updates…**.
After the ZIP downloads, choose **Later**, quit and verify the old version
still launches. Use the same menu command and choose **Restart and Install**.
Verify the new version opens with the same project and description. Keep the ZIP and update metadata available
alongside the DMG for [electron-updater](https://github.com/electron-userland/electron-builder/blob/electron-builder%4026.18.0/website/docs/features/auto-update.md).
