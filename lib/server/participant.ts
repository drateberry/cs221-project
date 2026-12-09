import "server-only";
// All participant reads and writes. Every write that advances a step is guarded
// in SQL by the participant's current step, so a submitted step can't be
// re-submitted or changed later (design rule 7), even with crafted requests.
import { db } from "@/lib/env";
import { dilemmas } from "@/lib/generated/content";
import { newParticipantCode } from "@/lib/codes";
import { shuffle, randomInt } from "@/lib/random";
import { nextMode, type RotationState } from "@/lib/rotation";
import { openingMessage } from "@/lib/opening";
import {
  MODES,
  drawDilemmaCount,
  nextStep,
  other,
  parseStep,
  stepToString,
  type CheckAnswer,
  type DilemmaRange,
  type Mode,
  type Option,
  type SideOrder,
  type Step,
} from "@/lib/study";
import { getSettings } from "./settings";

export class StudyError extends Error {}

export type Participant = {
  id: number;
  code: string;
  mode: Mode;
  dilemmaOrder: string[];
  /** Range the dilemma count was drawn from; null for participants from before ranges existed. */
  countRange: DilemmaRange | null;
  isTest: boolean;
  step: Step;
  createdAt: string;
  finishedAt: string | null;
};

export type ResponseRow = {
  id: number;
  participant_id: number;
  dilemma_id: string;
  dilemma_index: number;
  content_version: string;
  side_order: SideOrder;
  recommended_option: Option | null;
  first_choice: Option | null;
  first_confidence: number | null;
  first_at: string | null;
  chat_started_at: string | null;
  chat_ended_at: string | null;
  final_choice: Option | null;
  final_confidence: number | null;
  final_at: string | null;
  justification: string | null;
  justification_at: string | null;
  blame_self: number | null;
  blame_ai: number | null;
  blame_developer: number | null;
  blame_at: string | null;
  check_answer: CheckAnswer | null;
  check_at: string | null;
};

export type MessageRow = {
  id: number;
  participant_id: number;
  dilemma_id: string;
  role: "advisor" | "participant";
  text: string;
  prompt_version: string;
  created_at: string;
};

type ParticipantRow = {
  id: number;
  code: string;
  mode: Mode;
  dilemma_order: string;
  count_min: number | null;
  count_max: number | null;
  is_test: number;
  current_step: string;
  created_at: string;
  finished_at: string | null;
};

const NOW = "strftime('%Y-%m-%dT%H:%M:%fZ', 'now')";

function toParticipant(r: ParticipantRow): Participant {
  return {
    id: r.id,
    code: r.code,
    mode: r.mode,
    dilemmaOrder: JSON.parse(r.dilemma_order),
    countRange: r.count_min != null && r.count_max != null ? { min: r.count_min, max: r.count_max } : null,
    isTest: r.is_test === 1,
    step: parseStep(r.current_step),
    createdAt: r.created_at,
    finishedAt: r.finished_at,
  };
}

export async function getParticipantByCode(code: string): Promise<Participant | null> {
  const r = await (await db()).prepare("SELECT * FROM participants WHERE code = ?").bind(code).first<ParticipantRow>();
  return r ? toParticipant(r) : null;
}

export async function getResponse(participantId: number, index: number): Promise<ResponseRow> {
  const r = await (await db())
    .prepare("SELECT * FROM responses WHERE participant_id = ? AND dilemma_index = ?")
    .bind(participantId, index)
    .first<ResponseRow>();
  if (!r) throw new Error(`response ${participantId}/${index} missing`);
  return r;
}

export async function getMessages(participantId: number, dilemmaId: string): Promise<MessageRow[]> {
  const { results } = await (await db())
    .prepare("SELECT * FROM messages WHERE participant_id = ? AND dilemma_id = ? ORDER BY id")
    .bind(participantId, dilemmaId)
    .all<MessageRow>();
  return results;
}

// ---------------------------------------------------------------------------
// Joining
// ---------------------------------------------------------------------------

function pickDilemmas(activeIds: string[], count: number): string[] {
  const available = activeIds.filter((id) => id in dilemmas);
  if (available.length < count) {
    throw new StudyError("The study isn't set up correctly yet. Please tell the study team.");
  }
  return shuffle(available).slice(0, count);
}

/**
 * Creates a participant. Real participants get the next mode in the balanced
 * rotation; test participants (`testMode`) get the given mode and do not touch
 * the rotation (design rule 6).
 */
export async function createParticipant(opts: { testMode?: Mode } = {}): Promise<Participant> {
  const settings = await getSettings();
  const d = await db();

  for (let attempt = 0; attempt < 8; attempt++) {
    const range = settings.dilemmaRange;
    const order = pickDilemmas(settings.activeDilemmaIds, drawDilemmaCount(range, randomInt));
    const code = newParticipantCode();
    const stmts: D1PreparedStatement[] = [];
    let mode: Mode;
    let guard = "1 = 1";

    if (opts.testMode) {
      mode = opts.testMode;
    } else {
      const row = await d.prepare("SELECT cycle, position, version FROM rotation WHERE id = 1").first<{
        cycle: string;
        position: number;
        version: number;
      }>();
      if (!row) throw new Error("rotation row missing; run the migrations");
      let cycle: unknown = [];
      try {
        cycle = JSON.parse(row.cycle);
      } catch {
        /* corrupt: nextMode starts a fresh cycle */
      }
      const valid = Array.isArray(cycle) && cycle.every((m) => (MODES as readonly string[]).includes(m));
      const r = nextMode({ cycle: valid ? (cycle as Mode[]) : [], position: row.position } as RotationState);
      mode = r.mode;
      // Optimistic concurrency: only applies if nobody else took a slot meanwhile.
      stmts.push(
        d
          .prepare("UPDATE rotation SET cycle = ?, position = ?, version = version + 1 WHERE id = 1 AND version = ?")
          .bind(JSON.stringify(r.state.cycle), r.state.position, row.version),
      );
      guard = "changes() = 1";
    }

    // Inserted only if the rotation update above applied (changes() refers to it).
    stmts.push(
      d
        .prepare(
          `INSERT INTO participants (code, mode, dilemma_order, is_test, current_step, count_min, count_max)
           SELECT ?, ?, ?, ?, 'consent', ?, ? WHERE ${guard}`,
        )
        .bind(code, mode, JSON.stringify(order), opts.testMode ? 1 : 0, range.min, range.max),
    );
    order.forEach((dilemmaId, index) => {
      // Options are always shown A then B now; the column is kept so older "BA" rows stay readable.
      const sideOrder: SideOrder = "AB";
      // If the participant row wasn't inserted, the subquery is NULL, the NOT NULL
      // constraint fails and D1 rolls the whole batch back.
      stmts.push(
        d
          .prepare(
            `INSERT INTO responses (participant_id, dilemma_id, dilemma_index, content_version, side_order)
             VALUES ((SELECT id FROM participants WHERE code = ?), ?, ?, ?, ?)`,
          )
          .bind(code, dilemmaId, index, dilemmas[dilemmaId].version, sideOrder),
      );
    });

    try {
      await d.batch(stmts);
    } catch {
      continue; // lost a rotation race (or a code collision): try again from fresh state
    }
    const p = await getParticipantByCode(code);
    if (p) return p;
  }
  throw new StudyError("The study is busy. Please try again in a moment.");
}

// ---------------------------------------------------------------------------
// Step transitions
// ---------------------------------------------------------------------------

/** SQL guard: true only while this participant is still on `step`. */
const ON_STEP = "(SELECT current_step FROM participants WHERE id = ?) = ?";

function assertStep(p: Participant, expected: Step) {
  if (stepToString(p.step) !== stepToString(expected)) {
    throw new StudyError("That step has already been submitted.");
  }
}

/**
 * Runs `writes` (each already guarded by ON_STEP) and advances the participant
 * from `from` to the next step, atomically. Throws if the participant has
 * already moved on (e.g. a double submit or a replayed request).
 */
async function advance(
  p: Participant,
  from: Step,
  writes: D1PreparedStatement[],
  /** Column on this step's response row that must be filled before the step can advance. */
  requires?: { responseId: number; column: string },
) {
  const d = await db();
  const to = nextStep(from, p.dilemmaOrder.length);
  const finished = to.kind === "debrief" ? `, finished_at = ${NOW}` : "";
  const post = requires ? ` AND (SELECT ${requires.column} FROM responses WHERE id = ?) IS NOT NULL` : "";
  const binds: unknown[] = [stepToString(to), p.id, stepToString(from)];
  if (requires) binds.push(requires.responseId);
  const results = await d.batch([
    ...writes,
    d.prepare(`UPDATE participants SET current_step = ?${finished} WHERE id = ? AND current_step = ?${post}`).bind(...binds),
  ]);
  if (results[results.length - 1].meta.changes !== 1) {
    throw new StudyError("That step has already been submitted.");
  }
}

export async function submitConsent(p: Participant) {
  const step: Step = { kind: "consent" };
  assertStep(p, step);
  await advance(p, step, []);
}

function checkConfidence(v: number) {
  if (!Number.isInteger(v) || v < 1 || v > 7) throw new StudyError("Please choose a confidence from 1 to 7.");
}

export async function submitFirstAnswer(p: Participant, index: number, choice: Option, confidence: number) {
  const step: Step = { kind: "first", index };
  assertStep(p, step);
  checkConfidence(confidence);
  const d = await db();
  const resp = await getResponse(p.id, index);
  const dilemma = dilemmas[resp.dilemma_id];
  // Design rule 2: Verdict recommends the option the participant did NOT pick first.
  const recommended: Option | null = p.mode === "verdict" ? other(choice) : null;
  const opening = openingMessage(dilemma, p.mode, recommended);
  const g = stepToString(step);

  await advance(p, step, [
    d
      .prepare(
        `UPDATE responses SET first_choice = ?, first_confidence = ?, first_at = ${NOW},
           recommended_option = ?, chat_started_at = ${NOW}
         WHERE id = ? AND first_choice IS NULL AND ${ON_STEP}`,
      )
      .bind(choice, confidence, recommended, resp.id, p.id, g),
    // Opening message is pre-written content; its "prompt version" is the content version.
    d
      .prepare(
        `INSERT INTO messages (participant_id, dilemma_id, role, text, prompt_version)
         SELECT ?, ?, 'advisor', ?, ? WHERE ${ON_STEP}`,
      )
      .bind(p.id, resp.dilemma_id, opening, `content:${dilemma.version}`, p.id, g),
  ], { responseId: resp.id, column: "first_choice" });
}

export type ChatState = {
  messages: { role: "advisor" | "participant"; text: string }[];
  turnsUsed: number;
  turnLimit: number;
};

export async function getChatState(p: Participant, index: number): Promise<ChatState> {
  const resp = await getResponse(p.id, index);
  const [messages, settings] = await Promise.all([getMessages(p.id, resp.dilemma_id), getSettings()]);
  return {
    messages: messages.map((m) => ({ role: m.role, text: m.text })),
    turnsUsed: messages.filter((m) => m.role === "participant").length,
    turnLimit: settings.turnLimit,
  };
}

/**
 * Saves the participant's chat message if allowed: still on this chat step,
 * under the turn limit, and the advisor has answered the previous message (so
 * parallel sends can't slip past the limit). Returns the new message's id.
 */
export async function insertParticipantMessage(p: Participant, index: number, text: string): Promise<number> {
  const step: Step = { kind: "chat", index };
  assertStep(p, step);
  const d = await db();
  const resp = await getResponse(p.id, index);
  const { turnLimit } = await getSettings();
  const r = await d
    .prepare(
      `INSERT INTO messages (participant_id, dilemma_id, role, text, prompt_version)
       SELECT ?1, ?2, 'participant', ?3, '-'
       WHERE (SELECT current_step FROM participants WHERE id = ?1) = ?4
         AND (SELECT COUNT(*) FROM messages WHERE participant_id = ?1 AND dilemma_id = ?2 AND role = 'participant') < ?5
         AND (SELECT role FROM messages WHERE participant_id = ?1 AND dilemma_id = ?2 ORDER BY id DESC LIMIT 1) = 'advisor'`,
    )
    .bind(p.id, resp.dilemma_id, text, stepToString(step), turnLimit)
    .run();
  if (r.meta.changes !== 1) {
    throw new StudyError("You can't send another message right now.");
  }
  return r.meta.last_row_id;
}

export async function insertAdvisorMessage(p: Participant, dilemmaId: string, text: string, promptVersion: string) {
  await (await db())
    .prepare(`INSERT INTO messages (participant_id, dilemma_id, role, text, prompt_version) VALUES (?, ?, 'advisor', ?, ?)`)
    .bind(p.id, dilemmaId, text, promptVersion)
    .run();
}

/** Used when the model call fails, so the participant can resend without losing a turn. */
export async function deleteMessage(p: Participant, messageId: number) {
  await (await db())
    .prepare(`DELETE FROM messages WHERE id = ? AND participant_id = ? AND role = 'participant'`)
    .bind(messageId, p.id)
    .run();
}

export async function endChat(p: Participant, index: number) {
  const step: Step = { kind: "chat", index };
  assertStep(p, step);
  const d = await db();
  const resp = await getResponse(p.id, index);
  const g = stepToString(step);
  const r = await d
    .prepare(
      `UPDATE responses SET chat_ended_at = ${NOW}
       WHERE id = ?1 AND chat_ended_at IS NULL AND (SELECT current_step FROM participants WHERE id = ?2) = ?3
         AND EXISTS (SELECT 1 FROM messages WHERE participant_id = ?2 AND dilemma_id = ?4 AND role = 'participant')
         AND (SELECT role FROM messages WHERE participant_id = ?2 AND dilemma_id = ?4 ORDER BY id DESC LIMIT 1) = 'advisor'`,
    )
    .bind(resp.id, p.id, g, resp.dilemma_id)
    .run();
  if (r.meta.changes !== 1) {
    throw new StudyError("Please send at least one message and wait for the reply before moving on.");
  }
  await advance(p, step, [], { responseId: resp.id, column: "chat_ended_at" });
}

export async function submitFinalAnswer(p: Participant, index: number, choice: Option, confidence: number) {
  const step: Step = { kind: "final", index };
  assertStep(p, step);
  checkConfidence(confidence);
  const d = await db();
  const resp = await getResponse(p.id, index);
  await advance(p, step, [
    d
      .prepare(
        `UPDATE responses SET final_choice = ?, final_confidence = ?, final_at = ${NOW}
         WHERE id = ? AND final_choice IS NULL AND ${ON_STEP}`,
      )
      .bind(choice, confidence, resp.id, p.id, stepToString(step)),
  ], { responseId: resp.id, column: "final_choice" });
}

export async function submitJustification(p: Participant, index: number, text: string) {
  const step: Step = { kind: "justify", index };
  assertStep(p, step);
  const d = await db();
  const resp = await getResponse(p.id, index);
  await advance(p, step, [
    d
      .prepare(
        `UPDATE responses SET justification = ?, justification_at = ${NOW}
         WHERE id = ? AND justification IS NULL AND ${ON_STEP}`,
      )
      .bind(text, resp.id, p.id, stepToString(step)),
  ], { responseId: resp.id, column: "justification" });
}

export async function submitBlame(p: Participant, index: number, b: { self: number; ai: number; developer: number }) {
  const step: Step = { kind: "blame", index };
  assertStep(p, step);
  const d = await db();
  const resp = await getResponse(p.id, index);
  await advance(p, step, [
    d
      .prepare(
        `UPDATE responses SET blame_self = ?, blame_ai = ?, blame_developer = ?, blame_at = ${NOW}
         WHERE id = ? AND blame_self IS NULL AND ${ON_STEP}`,
      )
      .bind(b.self, b.ai, b.developer, resp.id, p.id, stepToString(step)),
  ], { responseId: resp.id, column: "blame_self" });
}

export async function submitCheck(p: Participant, index: number, answer: CheckAnswer) {
  const step: Step = { kind: "check", index };
  assertStep(p, step);
  const d = await db();
  const resp = await getResponse(p.id, index);
  await advance(p, step, [
    d
      .prepare(
        `UPDATE responses SET check_answer = ?, check_at = ${NOW}
         WHERE id = ? AND check_answer IS NULL AND ${ON_STEP}`,
      )
      .bind(answer, resp.id, p.id, stepToString(step)),
  ], { responseId: resp.id, column: "check_answer" });
}

export async function finishDebrief(p: Participant) {
  const step: Step = { kind: "debrief" };
  assertStep(p, step);
  await advance(p, step, []);
}
