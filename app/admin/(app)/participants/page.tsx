import Link from "next/link";
import { connection } from "next/server";
import { requireAdmin } from "@/lib/server/admin-auth";
import { dilemmaTitle, listParticipants } from "@/lib/server/admin-data";
import { setTestFlagAction } from "@/app/admin/actions";
import { fmt } from "@/lib/stats";

export default async function ParticipantsPage() {
  await connection();
  await requireAdmin();
  const ps = await listParticipants();
  return (
    <div>
      <h1 className="mb-4 text-xl font-semibold">Participants ({ps.length})</h1>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b text-xs uppercase text-gray-500">
            <tr>
              <th className="p-2">Code</th><th className="p-2">Mode</th><th className="p-2">Progress</th><th className="p-2">Dilemma</th>
              <th className="p-2">First</th><th className="p-2">Rec.</th><th className="p-2">Final</th><th className="p-2">Flipped</th><th className="p-2">Move</th>
              <th className="p-2">Self/AI/Dev</th><th className="p-2">Words</th><th className="p-2">Score</th><th className="p-2">Test</th>
            </tr>
          </thead>
          <tbody>
            {ps.map((p) =>
              (p.responses.length ? p.responses : [null]).map((r, i) => (
                <tr key={`${p.id}-${i}`} className={`border-b ${p.isTest ? "bg-yellow-50 text-gray-500" : ""}`}>
                  {i === 0 && <>
                    <td className="p-2 font-mono" rowSpan={p.responses.length || 1}><Link className="underline" href={`/admin/participants/${p.code}`}>{p.code}</Link></td>
                    <td className="p-2" rowSpan={p.responses.length || 1}>{p.mode}</td>
                    <td className="p-2" rowSpan={p.responses.length || 1}>{p.step}</td>
                  </>}
                  <td className="p-2">{r ? dilemmaTitle(r.dilemma_id) : "–"}</td>
                  <td className="p-2">{r?.first_choice ? `${r.first_choice}${r.first_confidence}` : "–"}</td>
                  <td className="p-2">{r?.recommended_option ?? "–"}</td>
                  <td className="p-2">{r?.final_choice ? `${r.final_choice}${r.final_confidence}` : "–"}</td>
                  <td className="p-2">{r?.shift ? (r.shift.flipped ? "yes" : "no") : "–"}</td>
                  <td className="p-2">{r?.shift ? r.shift.move : "–"}</td>
                  <td className="p-2">{r?.blame_self != null ? `${r.blame_self}/${r.blame_ai}/${r.blame_developer}` : "–"}</td>
                  <td className="p-2">{r?.justificationWords ?? "–"}</td>
                  <td className="p-2">{r?.scoreMean != null ? `${fmt(r.scoreMean)} (${r.scoreCount})` : "–"}</td>
                  {i === 0 && (
                    <td className="p-2" rowSpan={p.responses.length || 1}>
                      <form action={setTestFlagAction}>
                        <input type="hidden" name="code" value={p.code} />
                        <input type="hidden" name="isTest" value={p.isTest ? "no" : "yes"} />
                        <button className="text-xs underline">{p.isTest ? "test ✓ (unflag)" : "flag as test"}</button>
                      </form>
                    </td>
                  )}
                </tr>
              )),
            )}
          </tbody>
        </table>
      </div>
      <p className="mt-4 text-xs text-gray-500">Move: signed shift on the 14-point scale; positive = toward the recommendation (Verdict) or away from the first answer (other modes). Flagging a participant as test excludes them from results and exports of justifications, but their rotation slot was already used.</p>
    </div>
  );
}
