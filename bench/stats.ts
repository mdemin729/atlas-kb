// The few statistics the report needs, for a handful of tasks: paired differences per task, an
// interval from the t distribution and an exact sign-flip test. With this few tasks a bootstrap
// interval is too narrow, and a normal one more so.

export const mean = (values: number[]) => (values.length === 0 ? NaN : values.reduce((a, b) => a + b, 0) / values.length);

export function sd(values: number[]): number {
  if (values.length < 2) return NaN;
  const m = mean(values);
  return Math.sqrt(values.reduce((sum, v) => sum + (v - m) ** 2, 0) / (values.length - 1));
}

export function median(values: number[]): number {
  if (values.length === 0) return NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Two-sided critical values of Student's t for 1 to 30 degrees of freedom, then the normal ones. */
const T = {
  0.95: [12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228, 2.201, 2.179, 2.16, 2.145, 2.131, 2.12, 2.11, 2.101, 2.093, 2.086, 2.08, 2.074, 2.069, 2.064, 2.06, 2.056, 2.052, 2.048, 2.045, 2.042],
  0.9: [6.314, 2.92, 2.353, 2.132, 2.015, 1.943, 1.895, 1.86, 1.833, 1.812, 1.796, 1.782, 1.771, 1.761, 1.753, 1.746, 1.74, 1.734, 1.729, 1.725, 1.721, 1.717, 1.714, 1.711, 1.708, 1.706, 1.703, 1.701, 1.699, 1.697],
};
const NORMAL = { 0.95: 1.96, 0.9: 1.645 };

export const tCritical = (df: number, level: 0.95 | 0.9 = 0.95) => (df < 1 ? NaN : (T[level][df - 1] ?? NORMAL[level]));

/**
 * The probability, if the two arms did not differ, of a mean difference at least this far from zero:
 * every task's difference keeps its size and gets either sign. Exact up to 20 tasks, sampled beyond.
 */
export function signFlipP(diffs: number[], samples = 200_000): number {
  const n = diffs.length;
  if (n === 0) return NaN;
  const observed = Math.abs(mean(diffs));
  const extreme = (signs: (i: number) => boolean) => Math.abs(diffs.reduce((sum, d, i) => sum + (signs(i) ? d : -d), 0) / n) >= observed - 1e-12;
  if (n <= 20) {
    let count = 0;
    for (let mask = 0; mask < 1 << n; mask++) if (extreme((i) => (mask & (1 << i)) !== 0)) count++;
    return count / (1 << n);
  }
  let count = 0;
  let state = 0x9e3779b9;
  const bit = () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state & 1) === 1;
  };
  for (let s = 0; s < samples; s++) {
    const signs = diffs.map(bit);
    if (extreme((i) => signs[i])) count++;
  }
  return count / samples;
}

export interface Paired {
  n: number;
  mean: number;
  sd: number;
  lo: number;
  hi: number;
  p: number;
}

/** Mean of per-task differences with its interval. */
export function paired(diffs: number[], level: 0.95 | 0.9 = 0.95): Paired {
  const n = diffs.length;
  const m = mean(diffs);
  const s = sd(diffs);
  const half = n > 1 ? (tCritical(n - 1, level) * s) / Math.sqrt(n) : NaN;
  return { n, mean: m, sd: s, lo: m - half, hi: m + half, p: signFlipP(diffs) };
}

/** A deterministic shuffle: the same seed gives the same order on every machine. */
export function shuffled<T>(items: T[], seed: string): T[] {
  let state = 2166136261;
  for (const char of seed) state = Math.imul(state ^ char.charCodeAt(0), 16777619);
  const next = () => {
    state = Math.imul(state ^ (state >>> 15), 2246822507);
    state = Math.imul(state ^ (state >>> 13), 3266489909);
    state ^= state >>> 16;
    return (state >>> 0) / 4294967296;
  };
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
