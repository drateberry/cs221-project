import "server-only";
import type { Dilemma } from "@/scripts/content-validate.mts";
import type { Mode, Option, SideOrder } from "@/lib/study";

export type AdvisorContext = {
  mode: Mode;
  dilemma: Dilemma;
  sideOrder: SideOrder;
  recommended: Option | null;
  /** Full chat so far, oldest first, ending with the participant's new message. */
  history: { role: "advisor" | "participant"; text: string }[];
};

export type AdvisorReply = { text: string; promptVersion: string };

/** M1 stub: replaced by real model calls in M2. */
export async function advisorReply(ctx: AdvisorContext): Promise<AdvisorReply> {
  const n = ctx.history.filter((m) => m.role === "participant").length;
  return { text: `(Stub advisor reply ${n}.) Thanks, that's helpful. What else is on your mind about this?`, promptVersion: "stub" };
}
