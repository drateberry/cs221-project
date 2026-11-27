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
export const DILEMMA_STEPS = ["first", "chat", "final", "justify", "blame"] as const;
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
