import "server-only";
// Read/write queries for the admin area. Every caller must have run requireAdmin().
import { db, env } from "@/lib/env";
import { dilemmas, rubric } from "@/lib/generated/content";
import { computeShift, type Shift } from "@/lib/shift";
import { countWords } from "@/lib/words";
import { createParticipant, type MessageRow, type ResponseRow } from "./participant";
import type { DilemmaRange, Mode } from "@/lib/study";

export type ParticipantSummary = {
  id: number;
  code: string;
  mode: Mode;
  isTest: boolean;
  step: string;
  createdAt: string;
  finishedAt: string | null;
  /** How many dilemmas this participant was assigned. */
  dilemmaCount: number;
  /** Range the count was drawn from; null for participants from before ranges existed. */
  countRange: DilemmaRange | null;
  responses: ResponseMeasures[];
};

export type ResponseMeasures = ResponseRow & {
  shift: Shift | null;
  justificationWords: number | null;
  /** Mean rubric total across scorers, or null if unscored. */
  scoreMean: number | null;
  scoreCount: number;
};

type PRow = {
  id: number;
  code: string;
  mode: Mode;
  dilemma_order: string;
  is_test: number;
  current_step: string;
  created_at: string;
  finished_at: string | null;
  count_min: number | null;
  count_max: number | null;
};

function measures(mode: Mode, r: ResponseRow, scores: number[]): ResponseMeasures {
  let shift: Shift | null = null;
  if (r.first_choice && r.first_confidence && r.final_choice && r.final_confidence) {
    shift = computeShift({
      mode,
      firstChoice: r.first_choice,
      firstConfidence: r.first_confidence,
      finalChoice: r.final_choice,
      finalConfidence: r.final_confidence,
      recommended: r.recommended_option,
    });
  }
  return {
    ...r,
    shift,
    justificationWords: r.justification ? countWords(r.justification) : null,
    scoreMean: scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null,
    scoreCount: scores.length,
  };
}

export async function listParticipants(): Promise<ParticipantSummary[]> {
  const d = await db();
  const [ps, rs, ss] = await d.batch<unknown>([
    d.prepare("SELECT * FROM participants ORDER BY id"),
    d.prepare("SELECT * FROM responses ORDER BY participant_id, dilemma_index"),
    d.prepare("SELECT response_id, total FROM scores"),
  ]);
  const scores = new Map<number, number[]>();
  for (const s of ss.results as { response_id: number; total: number }[]) {
    scores.set(s.response_id, [...(scores.get(s.response_id) ?? []), s.total]);
  }
  const byP = new Map<number, ResponseRow[]>();
  for (const r of rs.results as ResponseRow[]) byP.set(r.participant_id, [...(byP.get(r.participant_id) ?? []), r]);
  return (ps.results as PRow[]).map((p) => ({
    id: p.id,
    code: p.code,
    mode: p.mode,
    isTest: p.is_test === 1,
    step: p.current_step,
    createdAt: p.created_at,
    finishedAt: p.finished_at,
    dilemmaCount: (JSON.parse(p.dilemma_order) as unknown[]).length,
    countRange: p.count_min != null && p.count_max != null ? { min: p.count_min, max: p.count_max } : null,
    responses: (byP.get(p.id) ?? []).map((r) => measures(p.mode, r, scores.get(r.id) ?? [])),
  }));
}

export async function getParticipantDetail(code: string) {
  const all = await listParticipants();
  const p = all.find((x) => x.code === code);
  if (!p) return null;
  const { results } = await (await db())
    .prepare("SELECT * FROM messages WHERE participant_id = ? ORDER BY id")
    .bind(p.id)
    .all<MessageRow>();
  return { ...p, messages: results };
}

export async function setTestFlag(code: string, isTest: boolean) {
  await (await db()).prepare("UPDATE participants SET is_test = ? WHERE code = ?").bind(isTest ? 1 : 0, code).run();
}

export async function createTestParticipant(mode: Mode) {
  return createParticipant({ testMode: mode });
}

export async function saveSettings(s: {
  dilemmaRange: DilemmaRange;
  activeDilemmaIds: string[];
  turnLimit: number;
  isOpen: boolean;
  sessionCode: string;
}) {
  await (await db())
    .prepare(
      `UPDATE settings SET dilemmas_min = ?, dilemmas_max = ?, active_dilemma_ids = ?, turn_limit = ?, is_open = ?, session_code = ?,
         updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = 1`,
    )
    .bind(s.dilemmaRange.min, s.dilemmaRange.max, JSON.stringify(s.activeDilemmaIds), s.turnLimit, s.isOpen ? 1 : 0, s.sessionCode)
    .run();
}

// ---------------------------------------------------------------------------
// Blind ids: stable per response, not guessable from the public code, and not
// ordered by join time (which would hint at mode through the rotation).
// ---------------------------------------------------------------------------

async function blindKey() {
  const pw = (await env()).ADMIN_PASSWORD ?? "";
  return crypto.subtle.importKey("raw", new TextEncoder().encode(`blind:${pw}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
}

export async function blindId(responseId: number, key?: CryptoKey): Promise<string> {
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key ?? (await blindKey()), new TextEncoder().encode(String(responseId))));
  return "J" + [...sig.slice(0, 4)].map((b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
}

/** Completed justifications from non-test participants, as blind items in a stable shuffled order. */
export async function blindJustifications() {
  const { results } = await (await db())
    .prepare(
      `SELECT r.id, r.dilemma_id, r.final_choice, r.justification FROM responses r
       JOIN participants p ON p.id = r.participant_id
       WHERE p.is_test = 0 AND r.justification IS NOT NULL`,
    )
    .all<{ id: number; dilemma_id: string; final_choice: "A" | "B"; justification: string }>();
  const key = await blindKey();
  const items = await Promise.all(results.map(async (r) => ({ ...r, blindId: await blindId(r.id, key) })));
  return items.sort((a, b) => a.blindId.localeCompare(b.blindId));
}

// ---------------------------------------------------------------------------
// Scoring
// ---------------------------------------------------------------------------

export type ScoreRow = {
  id: number;
  response_id: number;
  scorer_name: string;
  criteria: string;
  total: number;
  rubric_version: string;
  created_at: string;
};

export async function allScores(): Promise<ScoreRow[]> {
  return (await (await db()).prepare("SELECT * FROM scores ORDER BY response_id, scorer_name").all<ScoreRow>()).results;
}

/** Next item for this scorer: their own random order, so two scorers don't see items in the same sequence. */
export async function nextForScorer(scorer: string) {
  const items = await blindJustifications();
  const done = new Set(
    (await (await db()).prepare("SELECT response_id FROM scores WHERE scorer_name = ?").bind(scorer).all<{ response_id: number }>()).results.map(
      (r) => r.response_id,
    ),
  );
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(`order:${scorer}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const ranked = await Promise.all(
    items.filter((i) => !done.has(i.id)).map(async (i) => ({ i, k: await blindId(i.id, key) })),
  );
  ranked.sort((a, b) => a.k.localeCompare(b.k));
  return { next: ranked[0]?.i ?? null, remaining: ranked.length, total: items.length };
}

export async function saveScore(scorer: string, responseId: number, criteria: Record<string, number>) {
  for (const c of rubric.criteria) {
    const v = criteria[c.id];
    if (!Number.isInteger(v) || v < c.min || v > c.max) throw new Error(`${c.label} must be a whole number from ${c.min} to ${c.max}`);
  }
  const total = rubric.criteria.reduce((a, c) => a + criteria[c.id], 0);
  // Only real, completed justifications can be scored.
  const r = await (await db())
    .prepare(
      `INSERT INTO scores (response_id, scorer_name, criteria, total, rubric_version)
       SELECT r.id, ?, ?, ?, ? FROM responses r JOIN participants p ON p.id = r.participant_id
       WHERE r.id = ? AND r.justification IS NOT NULL AND p.is_test = 0
       ON CONFLICT (response_id, scorer_name) DO NOTHING`,
    )
    .bind(scorer, JSON.stringify(criteria), total, rubric.version, responseId)
    .run();
  return r.meta.changes === 1;
}

/** Responses scored by 2+ scorers whose criteria differ, with blind ids only. */
export async function disagreements() {
  const scores = await allScores();
  const byResponse = new Map<number, ScoreRow[]>();
  for (const s of scores) byResponse.set(s.response_id, [...(byResponse.get(s.response_id) ?? []), s]);
  const key = await blindKey();
  const out: { blindId: string; scorers: { name: string; criteria: Record<string, number>; total: number }[] }[] = [];
  for (const [rid, rows] of byResponse) {
    if (rows.length < 2) continue;
    const parsed = rows.map((r) => ({ name: r.scorer_name, criteria: JSON.parse(r.criteria) as Record<string, number>, total: r.total }));
    const differs = rubric.criteria.some((c) => new Set(parsed.map((p) => p.criteria[c.id])).size > 1);
    if (differs) out.push({ blindId: await blindId(rid, key), scorers: parsed });
  }
  return out.sort((a, b) => a.blindId.localeCompare(b.blindId));
}

// ---------------------------------------------------------------------------
// Socratic review
// ---------------------------------------------------------------------------

export async function socraticAdvisorMessages() {
  const { results } = await (await db())
    .prepare(
      `SELECT m.id, m.text, m.prompt_version, m.created_at, m.dilemma_id, p.code, p.is_test, r.first_choice, r.final_choice
       FROM messages m
       JOIN participants p ON p.id = m.participant_id
       JOIN responses r ON r.participant_id = m.participant_id AND r.dilemma_id = m.dilemma_id
       WHERE p.mode = 'socratic' AND m.role = 'advisor'
       ORDER BY m.dilemma_id, m.id`,
    )
    .all<{
      id: number;
      text: string;
      prompt_version: string;
      created_at: string;
      dilemma_id: string;
      code: string;
      is_test: number;
      first_choice: "A" | "B" | null;
      final_choice: "A" | "B" | null;
    }>();
  return results;
}

export function dilemmaTitle(id: string) {
  return dilemmas[id]?.title ?? id;
}

// ---------------------------------------------------------------------------
// Reset: wipes every participant and everything attached to them, and restarts
// the rotation. Settings (and content) are kept. Irreversible.
// ---------------------------------------------------------------------------

export async function resetStudyData() {
  const d = await db();
  const before = await d.prepare("SELECT COUNT(*) AS n FROM participants").first<{ n: number }>();
  await d.batch([
    d.prepare("DELETE FROM scores"),
    d.prepare("DELETE FROM messages"),
    d.prepare("DELETE FROM responses"),
    d.prepare("DELETE FROM participants"),
    d.prepare("UPDATE rotation SET cycle = '[]', position = 0, version = version + 1 WHERE id = 1"),
  ]);
  return before?.n ?? 0;
}
