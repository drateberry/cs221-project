// Advisor prompt building and the model call. Shared by the app (lib/server/advisor.ts)
// and `npm run check:modes`, so both exercise exactly the same request.
// Imports use explicit .ts extensions and type-only imports so plain `node` can run it.
import Anthropic from "@anthropic-ai/sdk";
import type { Dilemma, Prompt } from "../scripts/content-validate.mts";
import type { Mode, Option, SideOrder } from "./study.ts";
import { considerationsBlock, recommendationSentence } from "./opening.ts";
import { ADVISOR_NAME, EFFORT, MAX_REPLY_TOKENS, MAX_REPLY_WORDS, MODEL_ID } from "./config.ts";

export type Turn = { role: "advisor" | "participant"; text: string };

export type AdvisorInput = {
  mode: Mode;
  dilemma: Dilemma;
  sideOrder: SideOrder;
  recommended: Option | null;
  /** Full chat so far, oldest first: the pre-written opening, then alternating turns, ending with the participant. */
  history: Turn[];
};

export function buildSystemPrompt(prompt: Prompt, x: Omit<AdvisorInput, "history">): string {
  if (x.mode === "verdict" && !x.recommended) throw new Error("Verdict needs a recommended option");
  const vars: Record<string, string> = {
    advisorName: ADVISOR_NAME,
    scenario: x.dilemma.scenario,
    optionA: x.dilemma.optionA,
    optionB: x.dilemma.optionB,
    // Same text and order the participant saw in the opening message.
    considerations: considerationsBlock(x.dilemma, x.sideOrder),
    recommendedLabel: x.recommended
      ? `Option ${x.recommended}: ${x.recommended === "A" ? x.dilemma.optionA : x.dilemma.optionB} ("${recommendationSentence(x.dilemma, x.recommended)}")`
      : "",
    socraticOpening: x.dilemma.socraticOpening,
    maxWords: String(MAX_REPLY_WORDS),
  };
  return prompt.template.replace(/\{\{\s*([a-zA-Z]+)\s*\}\}/g, (_, k: string) => vars[k] ?? "");
}

/**
 * The pre-written opening is already described in the system prompt, so the API
 * conversation starts at the participant's first message (the API requires the
 * first message to be from the user).
 */
export function toApiMessages(history: Turn[]): Anthropic.MessageParam[] {
  const turns = history[0]?.role === "advisor" ? history.slice(1) : history;
  if (turns.length === 0 || turns[turns.length - 1].role !== "participant") {
    throw new Error("history must end with a participant message");
  }
  return turns.map((t) => ({ role: t.role === "advisor" ? "assistant" : "user", content: t.text }));
}

export type AdvisorReply = { text: string; promptVersion: string };

export async function callAdvisor(client: Anthropic, prompt: Prompt, input: AdvisorInput): Promise<AdvisorReply> {
  // No temperature: current Claude models reject non-default sampling values.
  // Consistency comes from fixed prompts, low effort and the word cap.
  const res = await client.beta.messages.create({
    model: MODEL_ID,
    max_tokens: MAX_REPLY_TOKENS,
    output_config: { effort: EFFORT },
    system: buildSystemPrompt(prompt, input),
    messages: toApiMessages(input.history),
    // If the model declines in a category the server can retry, it re-runs on a fallback model;
    // the model that actually answered is recorded in prompt_version.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
  });
  if (res.stop_reason === "refusal") throw new Error(`advisor refused (${res.stop_details?.category ?? "no category"})`);
  const text = res.content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
    .map((b) => b.text)
    .join("\n")
    .trim();
  if (!text) throw new Error(`advisor returned no text (stop_reason ${res.stop_reason})`);
  return { text, promptVersion: `${prompt.version}|${res.model}` };
}
