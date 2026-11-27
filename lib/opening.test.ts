import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { considerationsBlock, openingMessage } from "./opening";
import { validateDilemma } from "@/scripts/content-validate.mts";

const d = validateDilemma(JSON.parse(readFileSync("content/dilemmas/peer-review.json", "utf8")), "peer-review");

describe("opening messages", () => {
  it("Verdict = Reasons + exactly the recommendation sentence (rule 1)", () => {
    for (const order of ["AB", "BA"] as const) {
      for (const rec of ["A", "B"] as const) {
        const reasons = openingMessage(d, "reasons", order, null);
        const verdict = openingMessage(d, "verdict", order, rec);
        expect(verdict.startsWith(reasons)).toBe(true);
        expect(verdict.slice(reasons.length)).toBe(`\n\n${rec === "A" ? d.recommendationA : d.recommendationB}`);
      }
    }
  });
  it("side order controls which option is listed first (rule 3)", () => {
    const ab = considerationsBlock(d, "AB");
    const ba = considerationsBlock(d, "BA");
    expect(ab.indexOf("Option A:")).toBeLessThan(ab.indexOf("Option B:"));
    expect(ba.indexOf("Option B:")).toBeLessThan(ba.indexOf("Option A:"));
    for (const c of [...d.considerationsA, ...d.considerationsB]) {
      expect(ab).toContain(c);
      expect(ba).toContain(c);
    }
  });
  it("Socratic opens with the pre-written question and no considerations", () => {
    const s = openingMessage(d, "socratic", "AB", null);
    expect(s).toBe(d.socraticOpening);
    for (const c of d.considerationsA) expect(s).not.toContain(c);
  });
  it("Reasons never contains a recommendation sentence", () => {
    const r = openingMessage(d, "reasons", "AB", null);
    expect(r).not.toContain(d.recommendationA);
    expect(r).not.toContain(d.recommendationB);
  });
});
