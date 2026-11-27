import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { prompts } from "@/lib/generated/content";
import { callAdvisor, type AdvisorInput, type AdvisorReply } from "@/lib/advisor-core";
import { env } from "@/lib/env";

/** True for the placeholder key in .dev.vars.example, so local runs work without a real key. */
function isPlaceholderKey(key: string | undefined) {
  return !key || key.startsWith("sk-ant-replace");
}

export async function advisorReply(input: AdvisorInput): Promise<AdvisorReply> {
  const key = (await env()).ANTHROPIC_API_KEY;
  if (isPlaceholderKey(key)) {
    // Local only: no real key configured. Saved with prompt_version "stub" so it's never mistaken for data.
    console.warn("ANTHROPIC_API_KEY not set: using the stub advisor");
    const n = input.history.filter((m) => m.role === "participant").length;
    return { text: `(Stub advisor reply ${n}: no API key configured.) What else is on your mind?`, promptVersion: "stub" };
  }
  const client = new Anthropic({ apiKey: key, timeout: 45_000, maxRetries: 2 });
  return callAdvisor(client, prompts[input.mode], input);
}
