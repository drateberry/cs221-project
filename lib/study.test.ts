import { describe, expect, it } from "vitest";
import { MAX_DILEMMAS, checkCorrect, drawDilemmaCount, isCheckAnswer, nextStep, parseStep, rangeProblem, stepToString, type Step } from "./study";
import { randomInt } from "./random";
import { countWords } from "./words";
import { newParticipantCode, normalizeCode } from "./codes";

function walk(n: number): string[] {
  const out: string[] = [];
  let s: Step = { kind: "consent" };
  while (s.kind !== "done") {
    out.push(stepToString(s));
    s = nextStep(s, n);
  }
  return out;
}

describe("step machine", () => {
  it("one dilemma", () => {
    expect(walk(1)).toEqual(["consent", "first:0", "chat:0", "final:0", "justify:0", "blame:0", "check:0", "debrief"]);
  });
  it("repeats screens 3-7 per dilemma", () => {
    expect(walk(2)).toEqual([
      "consent", "first:0", "chat:0", "final:0", "justify:0", "blame:0", "check:0",
      "first:1", "chat:1", "final:1", "justify:1", "blame:1", "check:1", "debrief",
    ]);
  });
  it("round-trips step strings and rejects junk", () => {
    for (const s of walk(3)) expect(stepToString(parseStep(s))).toBe(s);
    for (const bad of ["", "chat", "chat:x", "hack:0", "first:10"]) expect(() => parseStep(bad)).toThrow();
  });
});

describe("countWords", () => {
  it("counts words, ignoring punctuation-only tokens", () => {
    expect(countWords("")).toBe(0);
    expect(countWords("  one two\nthree  ")).toBe(3);
    expect(countWords("I chose B — because, well...")).toBe(5);
  });
});

describe("codes", () => {
  it("generates codes that normalise to themselves", () => {
    for (let i = 0; i < 50; i++) {
      const c = newParticipantCode();
      expect(c).toMatch(/^[2-9A-Z]{3}-[2-9A-Z]{3}-[2-9A-Z]{3}$/);
      expect(normalizeCode(c)).toBe(c);
      expect(normalizeCode(c.toLowerCase().replace(/-/g, " "))).toBe(c);
    }
  });
  it("rejects malformed codes", () => {
    for (const bad of ["", "ABC", "ABC-DEF-GH0", "ABC-DEF-GHIJ", "'; DROP TABLE"]) expect(normalizeCode(bad)).toBeNull();
  });
});

describe("manipulation check", () => {
  it("accepts only the four answers", () => {
    for (const ok of ["A", "B", "none", "unsure"]) expect(isCheckAnswer(ok)).toBe(true);
    for (const bad of ["", "a", "C", null, "NONE"]) expect(isCheckAnswer(bad)).toBe(false);
  });
  it("Verdict is correct only when naming the recommended option", () => {
    expect(checkCorrect("verdict", "B", "B")).toBe(true);
    expect(checkCorrect("verdict", "B", "A")).toBe(false);
    expect(checkCorrect("verdict", "B", "none")).toBe(false);
    expect(checkCorrect("verdict", "B", "unsure")).toBe(false);
  });
  it("Reasons and Socratic are correct only with 'none'", () => {
    for (const mode of ["reasons", "socratic"] as const) {
      expect(checkCorrect(mode, null, "none")).toBe(true);
      expect(checkCorrect(mode, null, "A")).toBe(false);
      expect(checkCorrect(mode, null, "unsure")).toBe(false);
    }
  });
});

describe("dilemma count range", () => {
  it("draws every count in [min, max] and nothing outside", () => {
    const r = { min: 1, max: 4 };
    const seen = new Set<number>();
    for (let k = 0; k < 4; k++) seen.add(drawDilemmaCount(r, () => k));
    expect([...seen].sort()).toEqual([1, 2, 3, 4]);
    expect(drawDilemmaCount({ min: 2, max: 2 }, (n) => n - 1)).toBe(2);
  });
  it("is roughly uniform with the real RNG", () => {
    const counts = [0, 0, 0, 0];
    for (let i = 0; i < 4000; i++) counts[drawDilemmaCount({ min: 1, max: 4 }, randomInt) - 1]++;
    for (const c of counts) expect(c).toBeGreaterThan(800);
  });
  it("validates ranges against the active dilemmas", () => {
    expect(rangeProblem({ min: 1, max: 4 }, 4)).toBeNull();
    expect(rangeProblem({ min: 3, max: 3 }, 4)).toBeNull();
    expect(rangeProblem({ min: 3, max: 2 }, 4)).toMatch(/above/);
    expect(rangeProblem({ min: 1, max: 5 }, 4)).toMatch(/more than the 4/);
    expect(rangeProblem({ min: 0, max: 2 }, 4)).toMatch(/whole numbers/);
    expect(rangeProblem({ min: NaN, max: 2 }, 4)).toMatch(/whole numbers/);
    expect(rangeProblem({ min: 1, max: MAX_DILEMMAS + 1 }, 99)).toMatch(/whole numbers/);
  });
});
