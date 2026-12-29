import { useEffect, useState } from "react";

const waveformCache = new Map<string, ReadonlyArray<number>>();

function extractPeaks(buffer: AudioBuffer, barCount: number): ReadonlyArray<number> {
  const channel = buffer.getChannelData(0);
  if (channel.length === 0) {
    return [];
  }
  const blockSize = Math.max(1, Math.floor(channel.length / barCount));
  const peaks: Array<number> = [];
  let maxPeak = 0.001;
  for (let i = 0; i < barCount; i += 1) {
    const start = i * blockSize;
    const end = Math.min(channel.length, start + blockSize);
    let peak = 0;
    for (let j = start; j < end; j += 1) {
      const abs = Math.abs(channel[j] ?? 0);
      if (abs > peak) {
        peak = abs;
      }
    }
    if (peak > maxPeak) {
      maxPeak = peak;
    }
    peaks.push(peak);
  }
  return peaks.map((p) => Math.max(0.08, p / maxPeak));
}

/**
 * Decodes real audio waveforms from generated voice/music URLs.
 * Returns only real decoded peaks (or undefined when unavailable — never invents waveforms).
 */
export function useRealWaveforms(
  urls: ReadonlyArray<{ readonly key: string; readonly url: string; readonly bars: number }>,
): ReadonlyMap<string, ReadonlyArray<number>> {
  const [waveforms, setWaveforms] = useState<Map<string, ReadonlyArray<number>>>(() => new Map());

  const signature = urls.map((item) => `${item.key}:${item.url}:${item.bars}`).join("|");

  useEffect(() => {
    if (urls.length === 0 || typeof AudioContext === "undefined") {
      return;
    }
    let cancelled = false;

    const decodeAll = async () => {
      const next = new Map<string, ReadonlyArray<number>>();
      const toFetch: Array<{ readonly key: string; readonly url: string; readonly bars: number }> =
        [];

      for (const item of urls) {
        const cached = waveformCache.get(item.url);
        if (cached) {
          next.set(item.key, cached);
        } else {
          toFetch.push(item);
        }
      }

      if (toFetch.length === 0) {
        if (!cancelled) {
          setWaveforms(next);
        }
        return;
      }

      const ctx = new AudioContext();
      try {
        for (const item of toFetch) {
          if (cancelled) {
            break;
          }
          try {
            const response = await fetch(item.url);
            if (!response.ok) {
              continue;
            }
            const arrayBuffer = await response.arrayBuffer();
            const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
            const peaks = extractPeaks(audioBuffer, item.bars);
            if (peaks.length > 0) {
              waveformCache.set(item.url, peaks);
              next.set(item.key, peaks);
            }
          } catch {
            // Skip unreadable audio; timeline draws clean bar without invented waveform
          }
        }
      } finally {
        void ctx.close().catch(() => undefined);
      }

      if (!cancelled) {
        setWaveforms(next);
      }
    };

    void decodeAll();
    return () => {
      cancelled = true;
    };
    // signature captures urls content stably
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  return waveforms;
}
