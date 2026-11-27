import { describe, expect, it } from "vitest";
import { nextMode, type RotationState } from "./rotation";
import { MODES, type Mode } from "./study";

describe("nextMode", () => {
  it("never lets counts differ by more than one, over many participants", () => {
    let state: RotationState = { cycle: [], position: 0 };
    const counts: Record<Mode, number> = { verdict: 0, reasons: 0, socratic: 0 };
    for (let i = 0; i < 300; i++) {
      const r = nextMode(state);
      state = r.state;
      counts[r.mode]++;
      const v = Object.values(counts);
      expect(Math.max(...v) - Math.min(...v)).toBeLessThanOrEqual(1);
    }
    expect(counts).toEqual({ verdict: 100, reasons: 100, socratic: 100 });
  });
  it("uses each mode exactly once per cycle", () => {
    let state: RotationState = { cycle: [], position: 0 };
    for (let c = 0; c < 20; c++) {
      const seen = new Set<Mode>();
      for (let i = 0; i < 3; i++) {
        const r = nextMode(state);
        state = r.state;
        seen.add(r.mode);
      }
      expect([...seen].sort()).toEqual([...MODES].sort());
    }
  });
  it("starts a fresh cycle from corrupt state", () => {
    const r = nextMode({ cycle: ["verdict"] as Mode[], position: 7 });
    expect(MODES).toContain(r.mode);
    expect(r.state.position).toBe(1);
    expect(r.state.cycle).toHaveLength(3);
  });
  it("orders vary between cycles (not a fixed sequence)", () => {
    const firsts = new Set<Mode>();
    for (let i = 0; i < 60; i++) firsts.add(nextMode({ cycle: [], position: 0 }).mode);
    expect(firsts.size).toBe(3);
  });
});
