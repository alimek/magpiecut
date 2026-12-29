import { describe, expect, it } from "vite-plus/test";
import { plainNotes, updateFailure } from "../src/main/update-policy";
import { canInstallReadyUpdate, shouldShowUpdateNotice } from "../src/renderer/rules/update-rules";

describe("reporting update failures", () => {
  it("distinguishes an empty GitHub feed from a failed connection", () => {
    expect(updateFailure(new Error("No published versions on GitHub"))).toBe("NoRelease");
    expect(updateFailure(new Error("Cannot find latest-mac.yml: 404"))).toBe("NoRelease");
    expect(
      updateFailure(new Error("Cannot parse releases feed: net::ERR_INTERNET_DISCONNECTED")),
    ).toBe("Offline");
    expect(updateFailure(new Error("Cannot parse releases feed: 503"))).toBe("Unavailable");
  });
  it("distinguishes moving the app from downloading a fresh copy", () => {
    expect(updateFailure(Object.assign(new Error(), { code: "EROFS" }))).toBe("ReadOnly");
    expect(updateFailure(new Error("sha512 checksum mismatch"))).toBe("DamagedDownload");
    expect(updateFailure(new Error("The update has an invalid signature"))).toBe("DamagedDownload");
  });
});

it("keeps the words, paragraphs and symbols in GitHub release notes", () => {
  expect(
    plainNotes(
      "<p>Video &amp; audio</p><ul><li>Fix <a href='https://example.org'>export</a></li><li>&#x2713; Faster</li></ul>",
    ),
  ).toBe("Video & audio\nFix export\n✓ Faster");
});

it("leaves out the version line and the commit and issue numbers", () => {
  expect(
    plainNotes(
      "<h2><a href='#'>1.2.0</a> (2026-12-29)</h2><h3>Features</h3><ul><li>add 4K (HEVC) export (<a href='#'>#12</a>) (<a href='#'>a68e469</a>), refs <a href='#'>#7</a></li></ul>",
    ),
  ).toBe("Features\nadd 4K (HEVC) export");
});

const failed = (reason: "Offline" | "ReadOnly") =>
  ({ _tag: "Failed", installedVersion: "1.0.0", reason }) as const;

describe("update notice visibility and install guard", () => {
  it("hides silent states and shows downloading and installing notices", () => {
    expect(shouldShowUpdateNotice({ _tag: "Idle", installedVersion: "1.0.0" }, null, null)).toBe(
      false,
    );
    expect(
      shouldShowUpdateNotice({ _tag: "Checking", installedVersion: "1.0.0" }, null, null),
    ).toBe(false);
    expect(
      shouldShowUpdateNotice({ _tag: "Deferred", installedVersion: "1.0.0" }, null, null),
    ).toBe(false);
    expect(shouldShowUpdateNotice({ _tag: "Current", installedVersion: "1.0.0" }, null, null)).toBe(
      false,
    );
    expect(
      shouldShowUpdateNotice(
        { _tag: "Downloading", installedVersion: "1.0.0", version: "1.1.0", percent: 45 },
        "1.1.0",
        null,
      ),
    ).toBe(true);
    expect(
      shouldShowUpdateNotice({ _tag: "Installing", installedVersion: "1.0.0" }, "1.1.0", null),
    ).toBe(true);
  });

  it("hides a postponed version until a newer version arrives or the app restarts", () => {
    const v11 = { _tag: "Ready", installedVersion: "1.0.0", version: "1.1.0", notes: "" } as const;
    const v12 = { _tag: "Ready", installedVersion: "1.0.0", version: "1.2.0", notes: "" } as const;
    expect(shouldShowUpdateNotice(v11, null, null)).toBe(true);
    expect(shouldShowUpdateNotice(v11, "1.1.0", null)).toBe(false);
    expect(shouldShowUpdateNotice(v12, "1.1.0", null)).toBe(true);
  });

  it("stays quiet about a failed check in the background unless the user has to act", () => {
    expect(shouldShowUpdateNotice(failed("Offline"), null, null)).toBe(false);
    expect(shouldShowUpdateNotice(failed("Offline"), null, null, true)).toBe(true);
    expect(shouldShowUpdateNotice(failed("ReadOnly"), null, null)).toBe(true);
    expect(shouldShowUpdateNotice(failed("ReadOnly"), null, "ReadOnly")).toBe(false);
  });

  it("never allows installing while a job or export is running", () => {
    const ready = {
      _tag: "Ready",
      installedVersion: "1.0.0",
      version: "1.1.0",
      notes: "Notes",
    } as const;
    expect(canInstallReadyUpdate(ready, false)).toBe(true);
    expect(canInstallReadyUpdate(ready, true)).toBe(false);
    expect(
      canInstallReadyUpdate(
        { _tag: "Downloading", installedVersion: "1.0.0", version: "1.1.0", percent: 90 },
        false,
      ),
    ).toBe(false);
  });
});
