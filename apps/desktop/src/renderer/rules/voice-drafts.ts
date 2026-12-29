import type { ClipId, Cut } from "@magpiecut/core";

/** Words typed for the lines of one version that aren't in the film yet, by line. */
export type LineDrafts = ReadonlyMap<ClipId, string>;
/** By version. A version is of one film, so its ID also tells films apart. */
export type VoiceDrafts = ReadonlyMap<Cut["id"], LineDrafts>;

export const NO_LINE_DRAFTS: LineDrafts = new Map();

const withLines = (drafts: VoiceDrafts, cut: Cut["id"], lines: LineDrafts): VoiceDrafts => {
  const next = new Map(drafts);
  if (lines.size > 0) {
    next.set(cut, lines);
  } else {
    next.delete(cut);
  }
  return next;
};

/** What the line says already is not a change. */
export function changeDraft(
  drafts: VoiceDrafts,
  cut: Cut,
  lineId: ClipId,
  text: string,
): VoiceDrafts {
  const lines = new Map(drafts.get(cut.id));
  if (cut.voiceScript?.some((line) => line.id === lineId && line.text !== text)) {
    lines.set(lineId, text);
  } else {
    lines.delete(lineId);
  }
  return withLines(drafts, cut.id, lines);
}

/**
 * Takes the typed words along to the version made from the one they were typed in. Words for a line
 * the new version doesn't have stay behind, so going back still finds them.
 */
export function carryDrafts(drafts: VoiceDrafts, from: Cut["id"], to: Cut): VoiceDrafts {
  const typed = drafts.get(from);
  if (!typed || from === to.id) {
    return drafts;
  }
  const lines = new Map((to.voiceScript ?? []).map((line) => [line.id, line.text]));
  const entries = [...typed];
  const behind = new Map(entries.filter(([id]) => !lines.has(id)));
  const along = new Map(entries.filter(([id, text]) => lines.has(id) && lines.get(id) !== text));
  return withLines(withLines(drafts, from, behind), to.id, along);
}
