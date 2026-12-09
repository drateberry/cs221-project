import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { considerationsBlock, openingMessage } from "./opening";
import { validateDilemma } from "@/scripts/content-validate.mts";

const d = validateDilemma(JSON.parse(readFileSync("content/dilemmas/peer-review.json", "utf8")), "peer-review");

describe("opening messages", () => {
  it("Verdict = Reasons + exactly the recommendation sentence (rule 1)", () => {
    for (const rec of ["A", "B"] as const) {
      const reasons = openingMessage(d, "reasons", null);
      const verdict = openingMessage(d, "verdict", rec);
      expect(verdict.startsWith(reasons)).toBe(true);
      expect(verdict.slice(reasons.length)).toBe(`\n\n${rec === "A" ? d.recommendationA : d.recommendationB}`);
    }
  });
  it("always lists Option A before Option B (rule 3)", () => {
    const block = considerationsBlock(d);
    expect(block.indexOf("Option A:")).toBeGreaterThan(-1);
    expect(block.indexOf("Option A:")).toBeLessThan(block.indexOf("Option B:"));
    for (const c of [...d.considerationsA, ...d.considerationsB]) expect(block).toContain(c);
    for (const rec of ["A", "B"] as const) {
      const v = openingMessage(d, "verdict", rec);
      expect(v.indexOf("Option A:")).toBeLessThan(v.indexOf("Option B:"));
    }
  });
  it("Socratic opens with the pre-written question and no considerations", () => {
    const s = openingMessage(d, "socratic", null);
    expect(s).toBe(d.socraticOpening);
    for (const c of d.considerationsA) expect(s).not.toContain(c);
  });
  it("Reasons never contains a recommendation sentence", () => {
    const r = openingMessage(d, "reasons", null);
    expect(r).not.toContain(d.recommendationA);
    expect(r).not.toContain(d.recommendationB);
  });
});
