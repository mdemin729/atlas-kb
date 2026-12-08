// Counting what one caller does in a stretch of time, in memory: it is forgotten at a restart,
// which is as much as a limit against carelessness and casual abuse needs.

const MAX_KEYS = 10_000;

/** Allows `max` uses per key in every `windowMs`. */
export function rateLimiter(max: number, windowMs: number) {
  const uses = new Map<string, number[]>();
  const recent = (key: string, nowMs: number) => (uses.get(key) ?? []).filter((at) => at > nowMs - windowMs);
  return {
    /** Counts one use. Returns 0 when it is within the limit, otherwise the seconds to wait; a refused use is not counted. */
    take(key: string): number {
      if (max <= 0) return 0;
      const nowMs = Date.now();
      const times = recent(key, nowMs);
      if (times.length >= max) {
        uses.set(key, times);
        return Math.max(1, Math.ceil((times[0] + windowMs - nowMs) / 1000));
      }
      // The list of keys is bounded: when it is full, those with nothing recent go, and then all.
      if (!uses.has(key) && uses.size >= MAX_KEYS) {
        for (const other of uses.keys()) if (recent(other, nowMs).length === 0) uses.delete(other);
        if (uses.size >= MAX_KEYS) uses.clear();
      }
      times.push(nowMs);
      uses.set(key, times);
      return 0;
    },
    clear: () => uses.clear(),
  };
}
