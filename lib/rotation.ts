// Balanced mode assignment (design rule 6): modes are handed out in shuffled
// cycles of three, so counts per mode never differ by more than one.
import { MODES, type Mode } from "./study";
import { shuffle, type Rng } from "./random";

export type RotationState = { cycle: Mode[]; position: number };

export function nextMode(state: RotationState, rng?: Rng): { mode: Mode; state: RotationState } {
  const valid = state.cycle.length === MODES.length && state.position >= 0 && state.position < MODES.length;
  const cycle = valid ? state.cycle : shuffle(MODES, rng);
  const position = valid ? state.position : 0;
  return { mode: cycle[position], state: { cycle, position: position + 1 } };
}
