import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { buildSystemPrompt, toApiMessages } from "./advisor-core";
import { parsePrompt, validateDilemma } from "@/scripts/content-validate.mts";

const d = validateDilemma(JSON.parse(readFileSync("content/dilemmas/peer-review.json", "utf8")), "peer-review");
const p = (m: string) => parsePrompt(readFileSync(`content/prompts/${m}.md`, "utf8"), m);

describe("system prompts", () => {
  it("fill every variable", () => {
    for (const mode of ["verdict", "reasons", "socratic"] as const) {
      const s = buildSystemPrompt(p(mode), { mode, dilemma: d, sideOrder: "BA", recommended: mode === "verdict" ? "A" : null });
      expect(s).not.toMatch(/\{\{/);
      expect(s).toContain(d.scenario);
    }
  });
  it("Verdict names the recommended option; Reasons never contains a recommendation", () => {
    const v = buildSystemPrompt(p("verdict"), { mode: "verdict", dilemma: d, sideOrder: "AB", recommended: "B" });
    expect(v).toContain(d.recommendationB);
    expect(v).not.toContain(d.recommendationA);
    const r = buildSystemPrompt(p("reasons"), { mode: "reasons", dilemma: d, sideOrder: "AB", recommended: null });
    expect(r).not.toContain(d.recommendationA);
    expect(r).not.toContain(d.recommendationB);
  });
  it("Verdict without a recommendation is an error", () => {
    expect(() => buildSystemPrompt(p("verdict"), { mode: "verdict", dilemma: d, sideOrder: "AB", recommended: null })).toThrow();
  });
});

describe("toApiMessages", () => {
  it("drops the pre-written opening and maps roles", () => {
    expect(
      toApiMessages([
        { role: "advisor", text: "opening" },
        { role: "participant", text: "q1" },
        { role: "advisor", text: "a1" },
        { role: "participant", text: "q2" },
      ]),
    ).toEqual([
      { role: "user", content: "q1" },
      { role: "assistant", content: "a1" },
      { role: "user", content: "q2" },
    ]);
  });
  it("requires the history to end with the participant", () => {
    expect(() => toApiMessages([{ role: "advisor", text: "opening" }])).toThrow();
  });
});
