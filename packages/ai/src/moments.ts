import type { AssetDescription, DescriptionQuality, Moment } from "@magpiecut/core";

export type VideoPart = {
  readonly startMs: number;
  readonly lengthMs: number;
  readonly intervalMs: number;
};

export function videoParts(
  durationMs: number,
  quality: DescriptionQuality,
  contextTokens?: number,
): ReadonlyArray<VideoPart> {
  if (durationMs <= 0) {
    return [];
  }
  // Reserve room for the schema, time labels and answer. Ten seconds fit on two sheets
  // even with two extra tiles for each of the ten strongest changes. Quick needs one per minute.
  const size = contextTokens && contextTokens < 8192 && quality !== "quick" ? 10_000 : 60_000;
  // A container can run a few milliseconds past the last frame. Avoid a whole extra request.
  const length = Math.max(1, Math.ceil((durationMs - 999) / size));
  return Array.from({ length }, (_, index) => ({
    startMs: index * size,
    lengthMs: index === length - 1 ? durationMs - index * size : size,
    intervalMs: quality === "quick" ? 5000 : 1000,
  }));
}

/** Join on the video clock. A part boundary or a sound in the background is not a pause. */
export function phrases(words: ReadonlyArray<Moment>) {
  const result: Array<Moment> = [];
  for (const word of words) {
    const current = result.at(-1);
    if (
      !current ||
      word.startMs - current.endMs >= 600 ||
      word.endMs - current.startMs > 10_000 ||
      /[.!?…。！？]["'”’»)]*$/u.test(current.summary)
    ) {
      result.push(word);
    } else {
      result[result.length - 1] = {
        ...current,
        endMs: word.endMs,
        summary: current.summary + " " + word.summary,
      };
    }
  }
  return result;
}

const middle = (word: Moment) => (word.startMs + word.endMs) / 2;
const wordText = (w: Moment) => w.summary.toLowerCase().replaceAll(/\p{P}+$/gu, "");

/** The same word can land on either side of the cut in two passes. Resume after
 * the last word already kept, even if its punctuation changed. Distinct repeated
 * words stay separate because their time ranges do not overlap. */
function continuation(
  previous: Moment | undefined,
  incoming: ReadonlyArray<Moment>,
  offset: number,
) {
  if (!previous) {
    return incoming.filter((w) => middle(w) >= offset);
  }
  let best = 0,
    index = -1;
  for (const [i, word] of incoming.entries()) {
    if (word.startMs >= previous.endMs) {
      break;
    }
    const overlap = Math.min(previous.endMs, word.endMs) - Math.max(previous.startMs, word.startMs);
    if (overlap <= 0) {
      continue;
    }
    const fraction =
      overlap / Math.max(previous.endMs - previous.startMs, word.endMs - word.startMs);
    // Different spellings, such as a number written in digits, can still coincide.
    const score =
      wordText(previous) === wordText(word) ? 1 + fraction : fraction >= 0.6 ? fraction : 0;
    if (score > best) {
      best = score;
      index = i;
    }
  }
  return index < 0 ? incoming.filter((w) => middle(w) >= offset) : incoming.slice(index + 1);
}

function snapVisual(moment: Moment, edges: ReadonlyArray<number>, length: number): Moment {
  if (moment.kind === "sound") {
    return moment;
  }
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
    return closest;
  };
  const startMs = snap(moment.startMs),
    endMs = snap(moment.endMs);
  return startMs < endMs ? { ...moment, startMs, endMs } : moment;
}

type DescribedPart = {
  readonly startMs: number;
  readonly lengthMs: number;
  readonly changesMs: ReadonlyArray<number>;
  readonly description: AssetDescription;
};

/** Only a complete set of parts becomes a reusable description. */
export function joinParts(parts: ReadonlyArray<DescribedPart>): AssetDescription {
  const last = parts.at(-1);
  if (!last) {
    throw new Error("Missing video parts");
  }
  const notes = parts.map((p) => p.description);
  const duration = last.startMs + last.lengthMs;
  const words: Array<Moment> = [];
  const moments: Array<Moment> = [];
  const previous = new Map<string, number>();
  for (const { startMs: offset, lengthMs, description } of parts) {
    const incoming: Array<Moment> = [];
    const fit = (ms: number) => offset + Math.min(lengthMs, Math.max(0, Math.round(ms)));
    for (const moment of description.moments.toSorted((a, b) => a.startMs - b.startMs)) {
      if (moment.kind === "speech") {
        const word = {
          ...moment,
          startMs: Math.max(0, offset + moment.startMs),
          endMs: Math.min(duration, offset + moment.endMs),
        };
        if (word.endMs > word.startMs && middle(word) < offset + lengthMs) {
          incoming.push(word);
        }
        continue;
      }
      const startMs = fit(moment.startMs),
        endMs = fit(moment.endMs);
      if (endMs <= startMs) {
        continue;
      }
      const key = JSON.stringify([moment.kind ?? "scene", moment.quality, moment.summary]);
      const index = previous.get(key);
      const before = index === undefined ? undefined : moments[index];
      if (
        index !== undefined &&
        before &&
        before.endMs >= startMs &&
        (moment.kind === "sound" || startMs === offset)
      ) {
        moments[index] = { ...before, endMs: Math.max(endMs, before.endMs) };
      } else {
        previous.set(key, moments.length);
        moments.push({ ...moment, startMs, endMs });
      }
    }
    words.push(...continuation(words.at(-1), incoming, offset));
  }
  const speech = phrases(words);
  const edges = [
    ...speech.flatMap((m) => [m.startMs, m.endMs]),
    ...parts.flatMap((p) =>
      p.changesMs.filter((ms) => ms >= 0 && ms <= p.lengthMs).map((ms) => p.startMs + ms),
    ),
  ];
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
    moments: [...moments.map((m) => snapVisual(m, edges, duration)), ...speech].toSorted(
      (a, b) => a.startMs - b.startMs,
    ),
  };
}
