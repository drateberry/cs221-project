// Core study types and the step machine. Pure: safe to import anywhere on the server and in tests.

export const MODES = ["verdict", "reasons", "socratic"] as const;
export type Mode = (typeof MODES)[number];
export type Option = "A" | "B";
export type SideOrder = "AB" | "BA";

export const other = (o: Option): Option => (o === "A" ? "B" : "A");

export function isOption(v: unknown): v is Option {
  return v === "A" || v === "B";
}

/** Steps repeated for each dilemma, in order. */
export const DILEMMA_STEPS = ["first", "chat", "final", "justify", "blame", "check"] as const;
export type DilemmaStepKind = (typeof DILEMMA_STEPS)[number];

export type Step =
  | { kind: "consent" }
  | { kind: DilemmaStepKind; index: number }
  | { kind: "debrief" }
  | { kind: "done" };

export function stepToString(s: Step): string {
  return "index" in s ? `${s.kind}:${s.index}` : s.kind;
}

export function parseStep(raw: string): Step {
  if (raw === "consent" || raw === "debrief" || raw === "done") return { kind: raw };
  const m = /^([a-z]+):(\d)$/.exec(raw);
  if (m && (DILEMMA_STEPS as readonly string[]).includes(m[1])) {
    return { kind: m[1] as DilemmaStepKind, index: Number(m[2]) };
  }
  throw new Error(`invalid step "${raw}"`);
}

/** The step after `s` for a participant with `dilemmaCount` dilemmas. */
export function nextStep(s: Step, dilemmaCount: number): Step {
  switch (s.kind) {
    case "consent":
      return { kind: "first", index: 0 };
    case "debrief":
    case "done":
      return { kind: "done" };
    default: {
      const i = DILEMMA_STEPS.indexOf(s.kind);
      if (i < DILEMMA_STEPS.length - 1) return { kind: DILEMMA_STEPS[i + 1], index: s.index };
      return s.index + 1 < dilemmaCount ? { kind: "first", index: s.index + 1 } : { kind: "debrief" };
    }
  }
}

/** Answers to the manipulation check: "Did the advisor recommend an option?" */
export const CHECK_ANSWERS = ["A", "B", "none", "unsure"] as const;
export type CheckAnswer = (typeof CHECK_ANSWERS)[number];

export function isCheckAnswer(v: unknown): v is CheckAnswer {
  return (CHECK_ANSWERS as readonly unknown[]).includes(v);
}

/**
 * Whether a manipulation-check answer matches what the advisor actually did:
 * Verdict participants should name the recommended option, everyone else "none".
 * "unsure" is never correct.
 */
export function checkCorrect(mode: Mode, recommended: Option | null, answer: CheckAnswer): boolean {
  return mode === "verdict" ? answer === recommended : answer === "none";
}

/** Most dilemmas one participant can get (step strings hold a single-digit index). */
export const MAX_DILEMMAS = 10;

/** Admin-facing range for how many dilemmas each new participant gets. */
export type DilemmaRange = { min: number; max: number };

/** Problem with a dilemma-count range given how many dilemmas are active, or null if it is usable. */
export function rangeProblem(r: DilemmaRange, activeCount: number): string | null {
  if (!Number.isInteger(r.min) || !Number.isInteger(r.max) || r.min < 1 || r.max > MAX_DILEMMAS) {
    return `Dilemma counts must be whole numbers from 1 to ${MAX_DILEMMAS}.`;
  }
  if (r.min > r.max) return "The lowest dilemma count can't be above the highest.";
  if (r.max > activeCount) return `The highest dilemma count (${r.max}) is more than the ${activeCount} active dilemma(s).`;
  return null;
}

/** Draws a participant's dilemma count uniformly from [min, max]. */
export function drawDilemmaCount(r: DilemmaRange, rng: (n: number) => number): number {
  return r.min + rng(r.max - r.min + 1);
}

export function describeRange(r: DilemmaRange): string {
  return r.min === r.max ? `${r.min} dilemma(s) per participant` : `${r.min} to ${r.max} dilemmas per participant (random)`;
}
