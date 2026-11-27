import { connection } from "next/server";
import { requireAdmin } from "@/lib/server/admin-auth";
import { listParticipants } from "@/lib/server/admin-data";
import { getSettings } from "@/lib/server/settings";
import { createTestParticipantAction } from "@/app/admin/actions";
import { MODES } from "@/lib/study";

export default async function AdminHome() {
  await connection();
  await requireAdmin();
  const [s, ps] = await Promise.all([getSettings(), listParticipants()]);
  const real = ps.filter((p) => !p.isTest);
  const count = (pred: (p: (typeof ps)[number]) => boolean) => real.filter(pred).length;
  return (
    <div className="space-y-8">
      <section>
        <h1 className="mb-3 text-xl font-semibold">Overview</h1>
        <p>Study is <strong>{s.isOpen ? "OPEN" : "closed"}</strong>{s.sessionCode && <> · session code <code className="font-mono">{s.sessionCode}</code></>} · {s.dilemmasPerParticipant} dilemma(s) per participant · turn limit {s.turnLimit}</p>
        <p className="mt-2">Real participants: {real.length} (finished {count((p) => !!p.finishedAt)}) · by mode: {MODES.map((m) => `${m} ${count((p) => p.mode === m)}`).join(", ")} · test participants: {ps.length - real.length}</p>
      </section>

      <section className="card space-y-3">
        <h2 className="font-semibold">Try the study as a test participant</h2>
        <p className="text-sm text-gray-600">Creates a participant flagged as test (excluded from results, doesn&apos;t use a rotation slot) in the mode you pick, and opens the study as them in this browser. Works even while the study is closed, as long as enough dilemmas are active.</p>
        <form action={createTestParticipantAction} className="flex flex-wrap gap-2">
          {MODES.map((m) => <button key={m} name="mode" value={m} className="btn-secondary">Start as {m}</button>)}
        </form>
      </section>

      <section>
        <h2 className="mb-2 font-semibold">Exports (CSV)</h2>
        {/* Plain <a download>: these are file downloads from a route handler, not pages. */}
        <ul className="list-disc space-y-1 pl-5 text-sm">
          <li><a download className="underline" href="/admin/export/participants">Participants with measures</a> (one row per participant and dilemma; includes test participants, flagged)</li>
          <li><a download className="underline" href="/admin/export/transcripts">All transcripts</a> (one row per message)</li>
          <li><a download className="underline" href="/admin/export/justifications">Justifications, mode hidden</a> (blind ids, non-test only)</li>
          <li><a download className="underline" href="/admin/export/scores">Rubric scores</a> (blind ids)</li>
        </ul>
      </section>
    </div>
  );
}
