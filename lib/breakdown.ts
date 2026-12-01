// Breakdowns for the results page. Pure, so it can be unit-tested.
//
// Why these splits exist:
// - Justification quality is confounded with flipping: someone who flipped is
//   defending a position they held for minutes. So scores are shown split by
//   flipped vs. stayed within each mode.
// - In Verdict the advisor always recommends the option NOT picked first, so
//   "flipped" means exactly "followed the advice". Blame toward the AI means
//   something different for those who followed it, so blame is split the same way.
import { summarize, type Summary } from "./stats";
import { CHECK_ANSWERS, checkCorrect, type CheckAnswer, type Mode, type Option } from "./study";

export type AnalysisRow = {
  mode: Mode;
  firstChoice: Option | null;
  recommended: Option | null;
  /** null until the final answer is in. */
  flipped: boolean | null;
  blameSelf: number | null;
  blameAi: number | null;
  /** Mean rubric total across scorers, or null if unscored. */
  score: number | null;
  checkAnswer: CheckAnswer | null;
};

export type GroupStats = { n: number; self: Summary; ai: Summary; score: Summary };

function group(rows: AnalysisRow[]): GroupStats {
  return {
    n: rows.length,
    self: summarize(rows.map((r) => r.blameSelf)),
    ai: summarize(rows.map((r) => r.blameAi)),
    score: summarize(rows.map((r) => r.score)),
  };
}

/** Rows of one mode split by whether the participant flipped (Verdict: followed the advice). */
export function splitByFlip(rows: AnalysisRow[], mode: Mode): { flipped: GroupStats; stayed: GroupStats } {
  const m = rows.filter((r) => r.mode === mode && r.flipped !== null);
  return { flipped: group(m.filter((r) => r.flipped)), stayed: group(m.filter((r) => !r.flipped)) };
}

export type CheckSummary = { answered: number; correct: number; counts: Record<CheckAnswer, number> };

/** Manipulation-check answers for one mode, and how many match what the advisor did. */
export function checkSummary(rows: AnalysisRow[], mode: Mode): CheckSummary {
  const counts = Object.fromEntries(CHECK_ANSWERS.map((a) => [a, 0])) as Record<CheckAnswer, number>;
  let answered = 0;
  let correct = 0;
  for (const r of rows) {
    if (r.mode !== mode || r.checkAnswer === null) continue;
    answered++;
    counts[r.checkAnswer]++;
    if (checkCorrect(mode, r.recommended, r.checkAnswer)) correct++;
  }
  return { answered, correct, counts };
}

/**
 * First answers across all modes. If they lean heavily one way, Verdict nearly
 * always pushes toward the same option, and recommendation direction is
 * confounded with option content.
 */
export function firstChoiceBalance(rows: { firstChoice: Option | null }[]): { A: number; B: number } {
  return {
    A: rows.filter((r) => r.firstChoice === "A").length,
    B: rows.filter((r) => r.firstChoice === "B").length,
  };
}
