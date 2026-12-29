import type { AssetDescription, DescriptionQuality, Moment } from "@magpiecut/core";

export type VideoPart = {
  readonly startMs: number;
  readonly lengthMs: number;
  readonly intervalMs: number;
};

export function videoParts(
  durationMs: number,
  quality: DescriptionQuality,
): ReadonlyArray<VideoPart> {
  if (durationMs <= 0) {
    return [];
  }
  const size = 60_000;
  // A container can run a few milliseconds past the last frame. Avoid a whole extra request.
  const length = Math.max(1, Math.ceil((durationMs - 999) / size));
  return Array.from({ length }, (_, index) => ({
    startMs: index * size,
    lengthMs: index === length - 1 ? durationMs - index * size : size,
    intervalMs: quality === "quick" ? 5000 : 1000,
  }));
}

export function fitMoments(
  visual: ReadonlyArray<Moment>,
  length: number,
  changes: ReadonlyArray<number> = [],
  audio: ReadonlyArray<Moment> = [],
): ReadonlyArray<Moment> {
  const edges = [
    ...changes,
    ...audio.flatMap((m) => (m.kind === "speech" ? [m.startMs, m.endMs] : [])),
  ];
  const fit = (ms: number) => Math.min(length, Math.max(0, Math.round(ms)));
  const snap = (ms: number) => {
    if (ms === 0 || ms === length) {
      return ms;
    }
    let distance = 500,
      closest = ms;
    for (const edge of edges) {
      const delta = Math.abs(edge - ms);
      if (delta <= distance) {
        closest = edge;
        distance = delta;
      }
    }
    return fit(closest);
  };
  const moments = visual.map((m) => {
    const startMs = fit(m.startMs),
      endMs = fit(m.endMs);
    const start = snap(startMs),
      end = snap(endMs);
    return start < end ? { ...m, startMs: start, endMs: end } : { ...m, startMs, endMs };
  });
  return [...moments, ...audio.map((m) => ({ ...m, startMs: fit(m.startMs), endMs: fit(m.endMs) }))]
    .filter((m) => m.endMs > m.startMs)
    .toSorted((a, b) => a.startMs - b.startMs);
}

/** Only a complete set of parts becomes a reusable description. A repeated word is still two words. */
export function joinParts(
  parts: ReadonlyArray<{ startMs: number; description: AssetDescription }>,
): AssetDescription {
  const last = parts.at(-1);
  if (!last) {
    throw new Error("Missing video parts");
  }
  const notes = parts.map((p) => p.description);
  const moments: Array<Moment> = [];
  const previous = new Map<string, number>();
  for (const { startMs: offset, description } of parts) {
    for (const moment of description.moments) {
      const startMs = moment.startMs + offset,
        endMs = moment.endMs + offset;
      const key = JSON.stringify([moment.kind ?? "scene", moment.quality, moment.summary]);
      const index = previous.get(key);
      const before = index === undefined ? undefined : moments[index];
      if (
        index !== undefined &&
        before &&
        before.endMs >= startMs &&
        moment.kind !== "speech" &&
        (moment.kind === "sound" || startMs === offset)
      ) {
        moments[index] = { ...before, endMs: Math.max(endMs, before.endMs) };
      } else {
        previous.set(key, moments.length);
        moments.push({ ...moment, startMs, endMs });
      }
    }
  }
  const summaries = [...new Set(notes.map((note) => note.summary))];
  const { subject, ...base } = last.description;
  return {
    ...base,
    ...(subject &&
      notes.every(
        (n) =>
          n.subject &&
          Math.abs(n.subject.x - subject.x) < 0.1 &&
          Math.abs(n.subject.y - subject.y) < 0.1,
      ) && { subject }),
    summary: (summaries.length <= 3
      ? summaries
      : [summaries[0], summaries[Math.floor(summaries.length / 2)], summaries.at(-1)]
    ).join(" "),
    details: [...new Set(notes.map((note) => note.details))].join("\n"),
    readableText: notes.some((note) => note.readableText),
    inputQuality: notes.some((n) => n.inputQuality === "preview") ? "preview" : base.inputQuality,
    moments,
  };
}
