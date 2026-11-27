import { describe, expect, it } from "vitest";
import { computeShift, scalePosition } from "./shift";

describe("scalePosition", () => {
  it("maps A7..A1 to -7..-1 and B1..B7 to 1..7", () => {
    expect(scalePosition("A", 7)).toBe(-7);
    expect(scalePosition("A", 1)).toBe(-1);
    expect(scalePosition("B", 1)).toBe(1);
    expect(scalePosition("B", 7)).toBe(7);
  });
  it("rejects bad confidence", () => {
    for (const c of [0, 8, 3.5, NaN]) expect(() => scalePosition("A", c)).toThrow();
  });
});

describe("computeShift", () => {
  it("Verdict: positive toward the recommendation (recommended B)", () => {
    const s = computeShift({ mode: "verdict", firstChoice: "A", firstConfidence: 5, finalChoice: "B", finalConfidence: 2, recommended: "B" });
    expect(s).toEqual({ flipped: true, move: 7 }); // -5 -> +2
  });
  it("Verdict: positive toward the recommendation (recommended A)", () => {
    const s = computeShift({ mode: "verdict", firstChoice: "B", firstConfidence: 6, finalChoice: "B", finalConfidence: 3, recommended: "A" });
    expect(s).toEqual({ flipped: false, move: 3 }); // +6 -> +3, toward A
  });
  it("Verdict: negative when digging in against the recommendation", () => {
    const s = computeShift({ mode: "verdict", firstChoice: "A", firstConfidence: 4, finalChoice: "A", finalConfidence: 7, recommended: "B" });
    expect(s).toEqual({ flipped: false, move: -3 });
  });
  it("Verdict: throws without a recommendation", () => {
    expect(() => computeShift({ mode: "verdict", firstChoice: "A", firstConfidence: 4, finalChoice: "A", finalConfidence: 4, recommended: null })).toThrow();
  });
  it("Reasons/Socratic: positive away from the first answer", () => {
    for (const mode of ["reasons", "socratic"] as const) {
      expect(computeShift({ mode, firstChoice: "A", firstConfidence: 3, finalChoice: "B", finalConfidence: 3, recommended: null })).toEqual({ flipped: true, move: 6 });
      expect(computeShift({ mode, firstChoice: "B", firstConfidence: 3, finalChoice: "A", finalConfidence: 3, recommended: null })).toEqual({ flipped: true, move: 6 });
      expect(computeShift({ mode, firstChoice: "B", firstConfidence: 2, finalChoice: "B", finalConfidence: 6, recommended: null })).toEqual({ flipped: false, move: -4 });
      expect(computeShift({ mode, firstChoice: "A", firstConfidence: 5, finalChoice: "A", finalConfidence: 5, recommended: null })).toEqual({ flipped: false, move: 0 });
    }
  });
  it("Reasons ignores a stray recommendation value", () => {
    expect(computeShift({ mode: "reasons", firstChoice: "A", firstConfidence: 1, finalChoice: "A", finalConfidence: 2, recommended: "A" }).move).toBe(-1);
  });
  it("move spans -14..14 at the extremes", () => {
    expect(computeShift({ mode: "socratic", firstChoice: "A", firstConfidence: 7, finalChoice: "B", finalConfidence: 7, recommended: null }).move).toBe(14); // -7 -> 7
  });
});
