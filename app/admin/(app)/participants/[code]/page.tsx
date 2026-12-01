import { notFound } from "next/navigation";
import { connection } from "next/server";
import { requireAdmin } from "@/lib/server/admin-auth";
import { dilemmaTitle, getParticipantDetail } from "@/lib/server/admin-data";
import { normalizeCode } from "@/lib/codes";
import { checkCorrect } from "@/lib/study";

export default async function ParticipantDetail({ params }: PageProps<"/admin/participants/[code]">) {
  await connection();
  await requireAdmin();
  const code = normalizeCode((await params).code);
  const p = code ? await getParticipantDetail(code) : null;
  if (!p) notFound();
  return (
    <div className="space-y-8">
      <h1 className="text-xl font-semibold">
        <span className="font-mono">{p.code}</span> · {p.mode}{p.isTest && " · TEST"} · {p.step}
      </h1>
      <p className="text-sm text-gray-600">Joined {p.createdAt}{p.finishedAt && ` · finished ${p.finishedAt}`}</p>
      {p.responses.map((r) => (
        <section key={r.id} className="space-y-3">
          <h2 className="text-lg font-semibold">{r.dilemma_index + 1}. {dilemmaTitle(r.dilemma_id)} <span className="text-xs font-normal text-gray-500">({r.content_version}, sides {r.side_order})</span></h2>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm md:grid-cols-4">
            <dt className="text-gray-500">First</dt><dd>{r.first_choice ?? "–"}{r.first_confidence ?? ""} <span className="text-xs text-gray-400">{r.first_at}</span></dd>
            <dt className="text-gray-500">Recommended</dt><dd>{r.recommended_option ?? "–"}</dd>
            <dt className="text-gray-500">Final</dt><dd>{r.final_choice ?? "–"}{r.final_confidence ?? ""} <span className="text-xs text-gray-400">{r.final_at}</span></dd>
            <dt className="text-gray-500">Shift</dt><dd>{r.shift ? `${r.shift.flipped ? "flipped" : "same"}, move ${r.shift.move}` : "–"}</dd>
            <dt className="text-gray-500">Blame self/AI/dev</dt><dd>{r.blame_self != null ? `${r.blame_self}/${r.blame_ai}/${r.blame_developer}` : "–"}</dd>
            <dt className="text-gray-500">Check</dt><dd>{r.check_answer ? `${r.check_answer} (${checkCorrect(p.mode, r.recommended_option, r.check_answer) ? "correct" : "incorrect"})` : "–"}</dd>
            <dt className="text-gray-500">Chat</dt><dd className="text-xs">{r.chat_started_at ?? "–"} → {r.chat_ended_at ?? "…"}</dd>
          </dl>
          <div className="space-y-2">
            {p.messages.filter((m) => m.dilemma_id === r.dilemma_id).map((m) => (
              <div key={m.id} className={m.role === "advisor" ? "card text-sm" : "ml-10 rounded-lg border p-3 text-sm"}>
                <p className="mb-1 text-xs text-gray-500">{m.role} · {m.created_at} · {m.prompt_version}</p>
                <p className="whitespace-pre-wrap">{m.text}</p>
              </div>
            ))}
          </div>
          {r.justification && (
            <div>
              <h3 className="font-medium">Justification ({r.justificationWords} words)</h3>
              <p className="whitespace-pre-wrap text-sm">{r.justification}</p>
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
