import { describe, expect, it } from "vitest";
import { checkSummary, firstChoiceBalance, splitByFlip, type AnalysisRow } from "./breakdown";

const row = (o: Partial<AnalysisRow>): AnalysisRow => ({
  mode: "verdict",
  firstChoice: "A",
  recommended: "B",
  flipped: false,
  blameSelf: null,
  blameAi: null,
  score: null,
  checkAnswer: null,
  ...o,
});

describe("splitByFlip", () => {
  it("separates flipped and stayed within one mode, ignoring other modes and unfinished rows", () => {
    const rows = [
      row({ flipped: true, blameSelf: 40, blameAi: 50, score: 4 }),
      row({ flipped: true, blameSelf: 60, blameAi: 30, score: 6 }),
      row({ flipped: false, blameSelf: 90, blameAi: 5, score: 8 }),
      row({ flipped: null, blameSelf: 0 }),
      row({ mode: "reasons", recommended: null, flipped: true, blameSelf: 10 }),
    ];
    const s = splitByFlip(rows, "verdict");
    expect(s.flipped.n).toBe(2);
    expect(s.flipped.self.mean).toBe(50);
    expect(s.flipped.ai.mean).toBe(40);
    expect(s.flipped.score.mean).toBe(5);
    expect(s.stayed.n).toBe(1);
    expect(s.stayed.self.mean).toBe(90);
  });
});

describe("checkSummary", () => {
  it("counts Verdict answers as correct only when they name the recommendation", () => {
    const rows = [
      row({ recommended: "B", checkAnswer: "B" }),
      row({ recommended: "A", checkAnswer: "A" }),
      row({ recommended: "B", checkAnswer: "none" }),
      row({ recommended: "B", checkAnswer: "unsure" }),
      row({ checkAnswer: null }),
    ];
    const s = checkSummary(rows, "verdict");
    expect(s.answered).toBe(4);
    expect(s.correct).toBe(2);
    expect(s.counts).toEqual({ A: 1, B: 1, none: 1, unsure: 1 });
  });
  it("counts 'none' as correct for non-Verdict modes", () => {
    const rows = [
      row({ mode: "socratic", recommended: null, checkAnswer: "none" }),
      row({ mode: "socratic", recommended: null, checkAnswer: "A" }),
    ];
    expect(checkSummary(rows, "socratic")).toMatchObject({ answered: 2, correct: 1 });
  });
});

describe("firstChoiceBalance", () => {
  it("counts first answers, skipping missing ones", () => {
    expect(firstChoiceBalance([row({ firstChoice: "A" }), row({ firstChoice: "B" }), row({ firstChoice: "A" }), row({ firstChoice: null })])).toEqual({ A: 2, B: 1 });
  });
});
