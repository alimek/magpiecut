import type { ClipId } from "@magpiecut/core";
import { useCallback, useEffect, useRef, useState } from "react";

/** Plays the recording of one line at a time. `getUrl` gives nothing after it has said why. */
export function useListen(getUrl: (lineId: ClipId) => Promise<string | null>) {
  const [playing, setPlaying] = useState<ClipId | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);

  const stop = useCallback(() => {
    audio.current?.pause();
    audio.current = null;
    setPlaying(null);
  }, []);

  const listen = useCallback(
    async (lineId: ClipId) => {
      stop();
      const sound = new Audio();
      audio.current = sound;
      const url = await getUrl(lineId);
      if (audio.current !== sound || url === null) {
        return;
      }
      const end = () => {
        if (audio.current === sound) {
          stop();
        }
      };
      sound.addEventListener("ended", end);
      sound.src = url;
      setPlaying(lineId);
      await sound.play().catch(end);
    },
    [getUrl, stop],
  );

  useEffect(() => () => audio.current?.pause(), []);

  return { playing, listen, stop };
}

export type Listening = ReturnType<typeof useListen>;
