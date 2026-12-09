import { isAdmin } from "@/lib/server/admin-auth";
import { allScores, blindId, blindJustifications, dilemmaTitle, listParticipants } from "@/lib/server/admin-data";
import { db } from "@/lib/env";
import { toCsv } from "@/lib/csv";
import { rubric } from "@/lib/generated/content";
import type { MessageRow } from "@/lib/server/participant";
import { checkCorrect } from "@/lib/study";

function csv(name: string, body: string) {
  return new Response(body, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${name}-${new Date().toISOString().slice(0, 10)}.csv"`,
      "cache-control": "no-store",
    },
  });
}

export async function GET(_req: Request, ctx: RouteContext<"/admin/export/[name]">) {
  if (!(await isAdmin())) return new Response("Not authorised", { status: 401 });
  const { name } = await ctx.params;

  if (name === "participants") {
    const ps = await listParticipants();
    const rows = ps.flatMap((p) =>
      p.responses.map((r) => [
        p.code, p.mode, p.isTest ? 1 : 0, p.step, p.createdAt, p.finishedAt,
        p.dilemmaCount, p.countRange?.min ?? null, p.countRange?.max ?? null,
        r.dilemma_id, r.dilemma_index, r.content_version, r.side_order, r.recommended_option,
        r.first_choice, r.first_confidence, r.final_choice, r.final_confidence,
        r.shift ? (r.shift.flipped ? 1 : 0) : null, r.shift?.move ?? null,
        r.blame_self, r.blame_ai, r.blame_developer, r.justificationWords, r.scoreMean, r.scoreCount,
        r.check_answer, r.check_answer ? (checkCorrect(p.mode, r.recommended_option, r.check_answer) ? 1 : 0) : null,
        r.first_at, r.chat_started_at, r.chat_ended_at, r.final_at, r.justification_at, r.blame_at, r.check_at,
      ]),
    );
    return csv("participants", toCsv([
      "code", "mode", "is_test", "current_step", "created_at", "finished_at",
      "dilemma_count", "count_min", "count_max",
      "dilemma_id", "dilemma_index", "content_version", "side_order", "recommended_option",
      "first_choice", "first_confidence", "final_choice", "final_confidence",
      "flipped", "shift_move", "blame_self", "blame_ai", "blame_developer", "justification_words", "score_mean", "score_count",
      "check_answer", "check_correct",
      "first_at", "chat_started_at", "chat_ended_at", "final_at", "justification_at", "blame_at", "check_at",
    ], rows));
  }

  if (name === "transcripts") {
    const { results } = await (await db())
      .prepare(
        `SELECT p.code, p.mode, p.is_test, m.* FROM messages m JOIN participants p ON p.id = m.participant_id ORDER BY m.participant_id, m.dilemma_id, m.id`,
      )
      .all<MessageRow & { code: string; mode: string; is_test: number }>();
    return csv("transcripts", toCsv(
      ["code", "mode", "is_test", "dilemma_id", "message_id", "role", "prompt_version", "created_at", "text"],
      results.map((m) => [m.code, m.mode, m.is_test, m.dilemma_id, m.id, m.role, m.prompt_version, m.created_at, m.text]),
    ));
  }

  if (name === "justifications") {
    const items = await blindJustifications();
    return csv("justifications-blind", toCsv(
      ["blind_id", "dilemma", "final_choice", "justification"],
      items.map((i) => [i.blindId, dilemmaTitle(i.dilemma_id), i.final_choice, i.justification]),
    ));
  }

  if (name === "scores") {
    const scores = await allScores();
    const rows = await Promise.all(scores.map(async (s) => {
      const c = JSON.parse(s.criteria) as Record<string, number>;
      return [await blindId(s.response_id), s.scorer_name, ...rubric.criteria.map((k) => c[k.id]), s.total, s.rubric_version, s.created_at];
    }));
    return csv("scores", toCsv(["blind_id", "scorer", ...rubric.criteria.map((c) => c.id), "total", "rubric_version", "created_at"], rows));
  }

  return new Response("Not found", { status: 404 });
}
