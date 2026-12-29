/** Of `getSoundLevels`. */
const LEVELS_PER_SECOND = 10;
/** Keeps silence visible as a thin line. */
const LOWEST_BAR = 0.08;

/** Bar heights for the part of a sound that a clip plays. A clip always starts with its sound. */
export function clipWaveform(
  levels: ReadonlyArray<number>,
  clipSeconds: number,
): ReadonlyArray<number> {
  // Compared with the whole sound, so a quiet start still looks quiet.
  const loudest = levels.reduce((max, level) => Math.max(max, level), 1);
  return levels
    .slice(0, Math.ceil(clipSeconds * LEVELS_PER_SECOND))
    .map((level) => Math.max(LOWEST_BAR, level / loudest));
}
