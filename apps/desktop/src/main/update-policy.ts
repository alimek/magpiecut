import type { UpdateFailure } from "@magpiecut/core";

export function updateFailure(error: unknown): UpdateFailure {
  const code = error instanceof Error && "code" in error ? String(error.code) : "";
  const detail = code + " " + (error instanceof Error ? error.message : "");
  if (
    /ERR_INTERNET_DISCONNECTED|ERR_NETWORK|ERR_NAME_NOT_RESOLVED|ERR_CONNECTION|ENOTFOUND|ENETUNREACH|ECONN|EAI_AGAIN|TIMED?_?OUT/iu.test(
      detail,
    )
  ) {
    return "Offline";
  }
  if (/EROFS|EACCES|EPERM|read.only|apptranslocation|disk image/iu.test(detail)) {
    return "ReadOnly";
  }
  if (/checksum|sha512|signature|code sign|corrupt|invalid zip|digest mismatch/iu.test(detail)) {
    return "DamagedDownload";
  }
  if (
    /NO_PUBLISHED_VERSIONS|No published versions on GitHub|CHANNEL_FILE_NOT_FOUND|\b404\b/iu.test(
      detail,
    )
  ) {
    return "NoRelease";
  }
  return "Unavailable";
}

const entities: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};
// GitHub's Atom feed contains HTML. Preserve paragraphs and list boundaries for text controls.
/** The words of a release for people: without markup, commit and issue numbers, or the version, which the notice has. */
export function plainNotes(html: string) {
  return html
    .replaceAll(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/giu, "")
    .replaceAll(/<\/?(?:p|li|br|div|h[1-6])\b[^>]*>/giu, "\n")
    .replaceAll(/<\/?[a-z][^>]*>/giu, "")
    .replaceAll(/&(#x[\da-f]+|#\d+|\w+);/giu, (match: string, key: string) => {
      if (!key.startsWith("#")) {
        return Object.hasOwn(entities, key) ? (entities[key] ?? match) : match;
      }
      const value = Number(key.slice(1).replace(/^x/iu, "0x"));
      return value > 0 && value <= 0x10_ff_ff ? String.fromCodePoint(value) : "";
    })
    .replaceAll(/ \((?:#\d+|[\da-f]{7,40})\)|, refs #\d+/gu, "")
    .replaceAll(/\n\s*\n/gu, "\n")
    .trim()
    .replace(/^\d+\.\d+\.\d+ \([\d-]+\)\n/u, "");
}
