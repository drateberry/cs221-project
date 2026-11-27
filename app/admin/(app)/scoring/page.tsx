import { connection } from "next/server";
import { cookies } from "next/headers";
import { requireAdmin } from "@/lib/server/admin-auth";
import { dilemmaTitle, disagreements, nextForScorer } from "@/lib/server/admin-data";
import { dilemmas, rubric } from "@/lib/generated/content";
import { ActionForm } from "@/components/ActionForm";
import { scoreAction, setScorerAction } from "@/app/admin/actions";

// Mode, participant code and transcript are never shown here.
export default async function ScoringPage() {
  await connection();
  await requireAdmin();
  const scorer = (await cookies()).get("scorer")?.value ?? "";
  const [queue, diffs] = await Promise.all([scorer ? nextForScorer(scorer) : null, disagreements()]);
  const item = queue?.next;
  const d = item ? dilemmas[item.dilemma_id] : null;
  return (
    <div className="space-y-8">
      <h1 className="text-xl font-semibold">Blind scoring</h1>
      <form action={setScorerAction} className="flex items-end gap-2">
        <label className="block text-sm">Your name (scores are saved under it)
          <input name="scorer" className="input mt-1" defaultValue={scorer} maxLength={40} />
        </label>
        <button className="btn-secondary">{scorer ? "Switch scorer" : "Start scoring"}</button>
      </form>

      {scorer && queue && (
        <section className="space-y-4">
          <p className="text-sm text-gray-600">Scoring as <strong>{scorer}</strong>: {queue.total - queue.remaining} of {queue.total} done.</p>
          {item && d ? (
            <>
              <div className="card space-y-2 text-sm">
                <p className="text-xs text-gray-500">Item {item.blindId} · {dilemmaTitle(item.dilemma_id)}</p>
                <p>Chose <strong>Option {item.final_choice}:</strong> {item.final_choice === "A" ? d.optionA : d.optionB}</p>
                <p className="whitespace-pre-wrap text-base">{item.justification}</p>
              </div>
              <ActionForm action={scoreAction} submitLabel="Save scores and show next">
                <input type="hidden" name="responseId" value={item.id} />
                {rubric.criteria.map((c) => (
                  <fieldset key={c.id}>
                    <legend className="font-medium">{c.label}</legend>
                    <p className="mb-1 text-sm text-gray-600">{c.description}</p>
                    <div className="flex gap-3">
                      {Array.from({ length: c.max - c.min + 1 }, (_, i) => c.min + i).map((v) => (
                        <label key={v} className="flex items-center gap-1"><input type="radio" name={`c_${c.id}`} value={v} required /> {v}</label>
                      ))}
                    </div>
                  </fieldset>
                ))}
              </ActionForm>
            </>
          ) : (
            <p>Nothing left for you to score.</p>
          )}
        </section>
      )}

      <section>
        <h2 className="mb-2 font-semibold">Disagreements ({diffs.length})</h2>
        {diffs.length === 0 ? <p className="text-sm text-gray-600">None yet. Items appear here once two scorers give different scores on any criterion.</p> : (
          <table className="text-left text-sm">
            <thead className="border-b text-xs uppercase text-gray-500"><tr><th className="p-2">Item</th><th className="p-2">Scorer</th>{rubric.criteria.map((c) => <th key={c.id} className="p-2">{c.label}</th>)}<th className="p-2">Total</th></tr></thead>
            <tbody>
              {diffs.flatMap((dd) => dd.scorers.map((s, i) => (
                <tr key={`${dd.blindId}-${s.name}`} className={i === dd.scorers.length - 1 ? "border-b" : ""}>
                  <td className="p-2 font-mono">{i === 0 ? dd.blindId : ""}</td><td className="p-2">{s.name}</td>
                  {rubric.criteria.map((c) => {
                    const differs = new Set(dd.scorers.map((x) => x.criteria[c.id])).size > 1;
                    return <td key={c.id} className={`p-2 ${differs ? "font-semibold text-red-700" : ""}`}>{s.criteria[c.id]}</td>;
                  })}
                  <td className="p-2">{s.total}</td>
                </tr>
              )))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
