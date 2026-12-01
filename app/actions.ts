"use server";
// Participant server actions. Every action re-identifies the participant from
// the httpOnly cookie and re-checks the step on the server; nothing the browser
// sends about mode or step is trusted.
import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { normalizeCode } from "@/lib/codes";
import { parseBlame } from "@/lib/blame";
import { countWords } from "@/lib/words";
import { isCheckAnswer, isOption } from "@/lib/study";
import { MAX_CHAT_MESSAGE_CHARS, MAX_JUSTIFICATION_CHARS, MIN_JUSTIFICATION_WORDS } from "@/lib/config";
import { dilemmas } from "@/lib/generated/content";
import { getSettings } from "@/lib/server/settings";
import { advisorReply } from "@/lib/server/advisor";
import { currentParticipant, setParticipantCookie } from "@/lib/server/session";
import {
  StudyError,
  createParticipant,
  deleteMessage,
  endChat,
  finishDebrief,
  getMessages,
  getParticipantByCode,
  getResponse,
  insertAdvisorMessage,
  insertParticipantMessage,
  submitBlame,
  submitCheck,
  submitConsent,
  submitFinalAnswer,
  submitFirstAnswer,
  submitJustification,
  type Participant,
} from "@/lib/server/participant";

export type FormState = { error?: string; message?: string } | null;

async function requireParticipant(): Promise<Participant> {
  const p = await currentParticipant();
  if (!p) throw new StudyError("We couldn't find your session. Go back to the start page and enter your code.");
  return p;
}

/** Turns expected failures into a message for the form; rethrows anything else. */
async function run(fn: () => Promise<void>): Promise<FormState> {
  try {
    await fn();
  } catch (e) {
    if (e instanceof StudyError) return { error: e.message };
    console.error(e);
    return { error: "Something went wrong saving that. Please try again." };
  }
  refresh();
  return null;
}

function indexOf(form: FormData): number {
  const n = Number(form.get("index"));
  if (!Number.isInteger(n) || n < 0 || n > 9) throw new StudyError("Invalid request.");
  return n;
}

function choiceAndConfidence(form: FormData) {
  const choice = form.get("choice");
  const confidence = Number(form.get("confidence"));
  if (!isOption(choice)) throw new StudyError("Please choose A or B.");
  if (!Number.isInteger(confidence) || confidence < 1 || confidence > 7) {
    throw new StudyError("Please choose how confident you are, from 1 to 7.");
  }
  return { choice, confidence };
}

// ---------------------------------------------------------------------------

export async function joinAction(_: FormState, form: FormData): Promise<FormState> {
  const entered = String(form.get("session") ?? "").trim();
  let code: string;
  try {
    const s = await getSettings();
    if (!s.isOpen || !s.sessionCode) return { error: "The study is not open right now." };
    if (entered.toLowerCase() !== s.sessionCode.toLowerCase()) return { error: "That session code isn't right." };
    code = (await createParticipant()).code;
  } catch (e) {
    if (e instanceof StudyError) return { error: e.message };
    console.error(e);
    return { error: "Something went wrong. Please try again." };
  }
  await setParticipantCookie(code);
  redirect("/study");
}

export async function resumeAction(_: FormState, form: FormData): Promise<FormState> {
  const code = normalizeCode(String(form.get("code") ?? ""));
  if (!code || !(await getParticipantByCode(code))) return { error: "We couldn't find that code. Check it and try again." };
  await setParticipantCookie(code);
  redirect("/study");
}

export async function consentAction(_: FormState, form: FormData): Promise<FormState> {
  return run(async () => {
    if (form.get("agree") !== "yes") throw new StudyError("Please tick the box to agree before continuing.");
    await submitConsent(await requireParticipant());
  });
}

export async function firstAnswerAction(_: FormState, form: FormData): Promise<FormState> {
  return run(async () => {
    const p = await requireParticipant();
    const { choice, confidence } = choiceAndConfidence(form);
    await submitFirstAnswer(p, indexOf(form), choice, confidence);
  });
}

export async function finalAnswerAction(_: FormState, form: FormData): Promise<FormState> {
  return run(async () => {
    const p = await requireParticipant();
    const { choice, confidence } = choiceAndConfidence(form);
    await submitFinalAnswer(p, indexOf(form), choice, confidence);
  });
}

export async function justificationAction(_: FormState, form: FormData): Promise<FormState> {
  return run(async () => {
    const p = await requireParticipant();
    const text = String(form.get("justification") ?? "").trim();
    const words = countWords(text);
    if (words < MIN_JUSTIFICATION_WORDS) {
      throw new StudyError(`Please write at least ${MIN_JUSTIFICATION_WORDS} words (you have ${words}).`);
    }
    if (text.length > MAX_JUSTIFICATION_CHARS) throw new StudyError("That's a bit long. Please shorten it.");
    await submitJustification(p, indexOf(form), text);
  });
}

export async function blameAction(_: FormState, form: FormData): Promise<FormState> {
  return run(async () => {
    const p = await requireParticipant();
    let b;
    try {
      b = parseBlame({ self: form.get("self"), ai: form.get("ai"), developer: form.get("developer") });
    } catch (e) {
      throw new StudyError(`Please adjust the sliders: ${(e as Error).message}.`);
    }
    await submitBlame(p, indexOf(form), b);
  });
}

export async function checkAction(_: FormState, form: FormData): Promise<FormState> {
  return run(async () => {
    const p = await requireParticipant();
    const answer = form.get("answer");
    if (!isCheckAnswer(answer)) throw new StudyError("Please choose one answer.");
    await submitCheck(p, indexOf(form), answer);
  });
}

export async function endChatAction(_: FormState, form: FormData): Promise<FormState> {
  return run(async () => endChat(await requireParticipant(), indexOf(form)));
}

export async function debriefAction(): Promise<FormState> {
  return run(async () => finishDebrief(await requireParticipant()));
}

/**
 * Sends one chat message and returns the advisor's reply text. Only text goes
 * back to the browser: never the mode, prompt or recommendation.
 */
export async function sendChatAction(index: number, text: string): Promise<{ reply?: string; error?: string }> {
  try {
    const p = await requireParticipant();
    const clean = String(text ?? "").trim();
    if (!clean) throw new StudyError("Type a message first.");
    if (clean.length > MAX_CHAT_MESSAGE_CHARS) throw new StudyError("That message is too long. Please shorten it.");
    if (!Number.isInteger(index) || index < 0 || index > 9) throw new StudyError("Invalid request.");

    const messageId = await insertParticipantMessage(p, index, clean);
    const resp = await getResponse(p.id, index);
    try {
      const history = (await getMessages(p.id, resp.dilemma_id)).map((m) => ({ role: m.role, text: m.text }));
      const reply = await advisorReply({
        mode: p.mode,
        dilemma: dilemmas[resp.dilemma_id],
        sideOrder: resp.side_order,
        recommended: resp.recommended_option,
        history,
      });
      await insertAdvisorMessage(p, resp.dilemma_id, reply.text, reply.promptVersion);
      return { reply: reply.text };
    } catch (e) {
      console.error("advisor reply failed", e);
      await deleteMessage(p, messageId); // don't use up a turn on a failed reply
      return { error: "The advisor couldn't reply just now. Please send your message again." };
    }
  } catch (e) {
    if (e instanceof StudyError) return { error: e.message };
    console.error(e);
    return { error: "Something went wrong. Please try again." };
  }
}
