/** Uniform random integer in [0, n) using the Web Crypto API (available in Workers and Node). */
export function randomInt(n: number): number {
  if (!Number.isInteger(n) || n <= 0) throw new Error("randomInt: n must be a positive integer");
  const limit = Math.floor(0x100000000 / n) * n; // reject to avoid modulo bias
  const buf = new Uint32Array(1);
  for (;;) {
    crypto.getRandomValues(buf);
    if (buf[0] < limit) return buf[0] % n;
  }
}

export type Rng = (n: number) => number;

/** Fisher-Yates shuffle; returns a new array. */
export function shuffle<T>(items: readonly T[], rng: Rng = randomInt): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = rng(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
