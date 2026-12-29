import { describe, expect, it } from "vite-plus/test";
import { plainNotes, updateFailure } from "../src/main/update-policy";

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
