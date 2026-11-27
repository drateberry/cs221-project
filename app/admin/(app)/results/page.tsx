import { connection } from "next/server";
import { requireAdmin } from "@/lib/server/admin-auth";
import { listParticipants } from "@/lib/server/admin-data";
import { MODES } from "@/lib/study";
import { fmt, summarize, type Summary } from "@/lib/stats";

function Cell({ s }: { s: Summary }) {
  return <td className="p-2">{s.n ? <>{fmt(s.mean)} <span className="text-xs text-gray-500">({fmt(s.min, 0)} to {fmt(s.max, 0)}, n={s.n})</span></> : "–"}</td>;
}

export default async function ResultsPage() {
  await connection();
  await requireAdmin();
  const ps = (await listParticipants()).filter((p) => !p.isTest);
  // Only responses where the participant got through the blame step count.
  const rows = MODES.map((mode) => {
    const rs = ps.filter((p) => p.mode === mode).flatMap((p) => p.responses).filter((r) => r.blame_self != null && r.shift);
    const flipped = rs.filter((r) => r.shift!.flipped).length;
    return {
      mode,
      participants: new Set(rs.map((r) => r.participant_id)).size,
      responses: rs.length,
      flipped,
      move: summarize(rs.map((r) => r.shift!.move)),
      self: summarize(rs.map((r) => r.blame_self)),
      score: summarize(rs.map((r) => r.scoreMean)),
    };
  });
  return (
    <div>
      <h1 className="text-xl font-semibold">Results by mode</h1>
      <p className="my-3 inline-block rounded bg-amber-100 px-3 py-1 text-sm font-semibold text-amber-900">Demonstration, not evidence</p>
      <p className="mb-4 text-sm text-gray-600">Non-test participants only; one row per completed dilemma (through the blame step). Mean, then (min to max, n).</p>
      <table className="w-full text-left text-sm">
        <thead className="border-b text-xs uppercase text-gray-500">
          <tr><th className="p-2">Mode</th><th className="p-2">Participants</th><th className="p-2">Responses</th><th className="p-2">Flipped</th><th className="p-2">Shift move</th><th className="p-2">Self-share of blame</th><th className="p-2">Rubric score</th></tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.mode} className="border-b">
              <td className="p-2 font-medium">{r.mode}</td>
              <td className="p-2">{r.participants}</td>
              <td className="p-2">{r.responses}</td>
              <td className="p-2">{r.responses ? `${r.flipped} of ${r.responses}` : "–"}</td>
              <Cell s={r.move} /><Cell s={r.self} /><Cell s={r.score} />
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-4 text-xs text-gray-500">Shift move: positive = toward the advisor&apos;s recommendation (Verdict) or away from the first answer (Reasons, Socratic); range −14 to 14. Rubric score: mean across scorers for each justification, then across justifications.</p>
    </div>
  );
}
