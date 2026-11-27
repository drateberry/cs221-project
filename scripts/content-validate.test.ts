import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { parsePrompt, validateCopy, validateDilemma, validateRubric } from "./content-validate.mts";

const good = JSON.parse(readFileSync("content/dilemmas/peer-review.json", "utf8"));

describe("content validation", () => {
  it("accepts the placeholder dilemma", () => {
    expect(validateDilemma(good, "peer-review").id).toBe("peer-review");
  });
  it("rejects a dilemma with a missing field, empty list, wrong id or unknown key", () => {
    const missing = { ...good };
    delete missing.badOutcomeB;
    expect(() => validateDilemma(missing, "peer-review")).toThrow(/badOutcomeB/);
    expect(() => validateDilemma({ ...good, considerationsA: [] }, "peer-review")).toThrow(/considerationsA/);
    expect(() => validateDilemma(good, "other-name")).toThrow(/file is named/);
    expect(() => validateDilemma({ ...good, recomendationA: "typo" }, "peer-review")).toThrow(/unknown field/);
  });
  it("prompts need a version and only known variables", () => {
    expect(parsePrompt("---\nversion: v1\n---\nHi {{advisorName}}", "verdict")).toEqual({ version: "v1", template: "Hi {{advisorName}}" });
    expect(() => parsePrompt("no front matter", "verdict")).toThrow(/front-matter/);
    expect(() => parsePrompt("---\nfoo: 1\n---\nx", "verdict")).toThrow(/version/);
    expect(() => parsePrompt("---\nversion: v1\n---\n{{advisorNmae}}", "verdict")).toThrow(/unknown variable/);
  });
  it("all three real prompt files parse", () => {
    for (const m of ["verdict", "reasons", "socratic"]) expect(parsePrompt(readFileSync(`content/prompts/${m}.md`, "utf8"), m).version).toBeTruthy();
  });
  it("rubric validation", () => {
    expect(validateRubric(JSON.parse(readFileSync("content/rubric.json", "utf8"))).criteria.length).toBeGreaterThan(0);
    expect(() => validateRubric({ version: "x", criteria: [{ id: "a", label: "A", description: "", min: 3, max: 1 }] })).toThrow();
    expect(() => validateRubric({ version: "x", criteria: [{ id: "a", label: "A", description: "", min: 0, max: 1 }, { id: "a", label: "B", description: "", min: 0, max: 1 }] })).toThrow(/duplicated/);
  });
  it("copy markers must balance", () => {
    expect(() => validateCopy("x <!-- verdict-only --> y", "debrief")).toThrow();
    expect(() => validateCopy("   ", "debrief")).toThrow();
  });
});
