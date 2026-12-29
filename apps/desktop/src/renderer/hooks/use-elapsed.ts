import { useEffect, useState } from "react";

/**
 * Returns whole elapsed seconds since `startedAt` (epoch ms), ticking once per second.
 * Returns 0 when `startedAt` is null.
 */
export function useElapsedSeconds(startedAt: number | null): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (startedAt === null) {
      return;
    }
    const id = setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => clearInterval(id);
  }, [startedAt]);

  if (startedAt === null) {
    return 0;
  }
  return Math.max(0, Math.floor((now - startedAt) / 1000));
}
