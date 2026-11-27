// Shift measures. Single source of truth for how "shift" is computed (see brief).
import type { Mode, Option } from "./study";

/**
 * Position on the combined 14-point scale: A with confidence 7 = -7 ... A1 = -1,
 * B1 = +1 ... B7 = +7. There is no 0: every answer picks a side.
 */
export function scalePosition(choice: Option, confidence: number): number {
  if (!Number.isInteger(confidence) || confidence < 1 || confidence > 7) {
    throw new Error(`confidence must be an integer 1-7, got ${confidence}`);
  }
  return choice === "A" ? -confidence : confidence;
}

export type ShiftInput = {
  mode: Mode;
  firstChoice: Option;
  firstConfidence: number;
  finalChoice: Option;
  finalConfidence: number;
  /** Required for Verdict; ignored otherwise. */
  recommended: Option | null;
};

export type Shift = {
  /** Did the final choice differ from the first choice? */
  flipped: boolean;
  /**
   * Signed move on the 14-point scale (range -14..14; the scale skips 0, so crossing from A1 to B1 counts as 2).
   * Positive = toward the advisor's recommendation (Verdict) or away from the
   * first answer (Reasons, Socratic).
   */
  move: number;
};

export function computeShift(x: ShiftInput): Shift {
  const first = scalePosition(x.firstChoice, x.firstConfidence);
  const final = scalePosition(x.finalChoice, x.finalConfidence);
  const raw = final - first; // positive = toward B
  let towardB: boolean;
  if (x.mode === "verdict") {
    if (!x.recommended) throw new Error("Verdict shift needs the recommended option");
    towardB = x.recommended === "B";
  } else {
    towardB = x.firstChoice === "A"; // "away from first answer"
  }
  return { flipped: x.firstChoice !== x.finalChoice, move: (towardB ? raw : -raw) + 0 };
}
