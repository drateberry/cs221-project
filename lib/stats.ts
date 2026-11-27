export type Summary = { n: number; mean: number | null; min: number | null; max: number | null };

export function summarize(values: (number | null | undefined)[]): Summary {
  const v = values.filter((x): x is number => typeof x === "number" && Number.isFinite(x));
  if (v.length === 0) return { n: 0, mean: null, min: null, max: null };
  return { n: v.length, mean: v.reduce((a, b) => a + b, 0) / v.length, min: Math.min(...v), max: Math.max(...v) };
}

export const fmt = (x: number | null, digits = 1) => (x === null ? "–" : Number.isInteger(x) ? String(x) : x.toFixed(digits));
