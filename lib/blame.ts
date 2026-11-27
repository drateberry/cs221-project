// Blame split validation: three whole-number shares that total exactly 100.
export type Blame = { self: number; ai: number; developer: number };

export function parseBlame(input: { self: unknown; ai: unknown; developer: unknown }): Blame {
  const out = {} as Blame;
  for (const k of ["self", "ai", "developer"] as const) {
    const raw = input[k];
    const n = typeof raw === "number" ? raw : typeof raw === "string" && /^\s*\d+\s*$/.test(raw) ? Number(raw) : NaN;
    if (!Number.isInteger(n) || n < 0 || n > 100) throw new Error(`${k} must be a whole number from 0 to 100`);
    out[k] = n;
  }
  const total = out.self + out.ai + out.developer;
  if (total !== 100) throw new Error(`the three shares must total 100 (they total ${total})`);
  return out;
}
