import { connection } from "next/server";
import { requireAdmin } from "@/lib/server/admin-auth";
import { allScores, listParticipants } from "@/lib/server/admin-data";
import { rubric } from "@/lib/generated/content";
import { MODES } from "@/lib/study";
import { fmt, summarize, type Summary } from "@/lib/stats";
import { checkSummary, firstChoiceBalance, splitByFlip, type AnalysisRow, type GroupStats } from "@/lib/breakdown";

function Cell({ s }: { s: Summary }) {
  return <td className="p-2">{s.n ? <>{fmt(s.mean)} <span className="text-xs text-gray-500">({fmt(s.min, 0)} to {fmt(s.max, 0)}, n={s.n})</span></> : "–"}</td>;
}

function GroupRow({ label, g }: { label: string; g: GroupStats }) {
  return (
    <tr className="border-b">
      <td className="p-2 pl-6 text-gray-700">{label}</td>
      <td className="p-2">{g.n}</td>
      <Cell s={g.score} /><Cell s={g.self} /><Cell s={g.ai} />
    </tr>
  );
}

const th = "p-2";

export default async function ResultsPage() {
  await connection();
  await requireAdmin();
  const [all, scores] = await Promise.all([listParticipants(), allScores()]);
  const ps = all.filter((p) => !p.isTest);

  // Only responses where the participant got through the blame step count.
  const completed = ps.flatMap((p) => p.responses.filter((r) => r.blame_self != null && r.shift).map((r) => ({ mode: p.mode, r })));
  const rows = MODES.map((mode) => {
    const rs = completed.filter((x) => x.mode === mode).map((x) => x.r);
    const flipped = rs.filter((r) => r.shift!.flipped).length;
    return {
      mode,
      participants: new Set(rs.map((r) => r.participant_id)).size,
      responses: rs.length,
      flipped,
      move: summarize(rs.map((r) => r.shift!.move)),
      self: summarize(rs.map((r) => r.blame_self)),
      ai: summarize(rs.map((r) => r.blame_ai)),
      score: summarize(rs.map((r) => r.scoreMean)),
    };
  });

  const analysis: AnalysisRow[] = completed.map(({ mode, r }) => ({
    mode,
    firstChoice: r.first_choice,
    recommended: r.recommended_option,
    flipped: r.shift?.flipped ?? null,
    blameSelf: r.blame_self,
    blameAi: r.blame_ai,
    score: r.scoreMean,
    checkAnswer: r.check_answer,
  }));
  // First-answer balance uses every non-test first answer, finished or not.
  const balance = firstChoiceBalance(ps.flatMap((p) => p.responses).map((r) => ({ firstChoice: r.first_choice })));
  const balanceTotal = balance.A + balance.B;
  const lopsided = balanceTotal >= 4 && Math.max(balance.A, balance.B) / balanceTotal >= 0.75;

  const rubricVersions = [...new Set(scores.map((s) => s.rubric_version || "(not recorded)"))];

  return (
    <div className="space-y-10">
      <section>
        <h1 className="text-xl font-semibold">Results by mode</h1>
        <p className="my-3 inline-block rounded bg-amber-100 px-3 py-1 text-sm font-semibold text-amber-900">Demonstration, not evidence</p>
        <p className="mb-4 text-sm text-gray-600">Non-test participants only; one row per completed dilemma (through the blame step). Mean, then (min to max, n).</p>
        <table className="w-full text-left text-sm">
          <thead className="border-b text-xs uppercase text-gray-500">
            <tr><th className={th}>Mode</th><th className={th}>Participants</th><th className={th}>Responses</th><th className={th}>Flipped</th><th className={th}>Shift move</th><th className={th}>Self-share of blame</th><th className={th}>AI share of blame</th><th className={th}>Rubric score</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.mode} className="border-b">
                <td className="p-2 font-medium">{r.mode}</td>
                <td className="p-2">{r.participants}</td>
                <td className="p-2">{r.responses}</td>
                <td className="p-2">{r.responses ? `${r.flipped} of ${r.responses}` : "–"}</td>
                <Cell s={r.move} /><Cell s={r.self} /><Cell s={r.ai} /><Cell s={r.score} />
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-4 text-xs text-gray-500">Shift move: positive = toward the advisor&apos;s recommendation (Verdict) or away from the first answer (Reasons, Socratic); range −14 to 14. Rubric score: mean across scorers for each justification, then across justifications.</p>
      </section>

      <section>
        <h2 className="text-lg font-semibold">Split by whether the participant flipped</h2>
        <p className="mb-4 text-sm text-gray-600">
          Someone who flipped is defending a position they held for only minutes, so compare justification scores within each split, not only across modes.
          In Verdict the advisor always argued for the other option, so <strong>flipped = followed the advice</strong>: compare their blame split with everyone else&apos;s.
        </p>
        <table className="w-full text-left text-sm">
          <thead className="border-b text-xs uppercase text-gray-500">
            <tr><th className={th}>Mode / group</th><th className={th}>n</th><th className={th}>Rubric score</th><th className={th}>Self-share of blame</th><th className={th}>AI share of blame</th></tr>
          </thead>
          <tbody>
            {MODES.map((mode) => {
              const s = splitByFlip(analysis, mode);
              return [
                <tr key={mode} className="border-b bg-gray-50"><td colSpan={5} className="p-2 font-medium">{mode}</td></tr>,
                <GroupRow key={`${mode}-f`} label={mode === "verdict" ? "Flipped (followed the advice)" : "Flipped"} g={s.flipped} />,
                <GroupRow key={`${mode}-s`} label={mode === "verdict" ? "Stayed (rejected the advice)" : "Stayed"} g={s.stayed} />,
              ];
            })}
          </tbody>
        </table>
      </section>

      <section>
        <h2 className="text-lg font-semibold">Manipulation check</h2>
        <p className="mb-4 text-sm text-gray-600">
          &ldquo;Did the advisor recommend one of the options?&rdquo; Correct means naming the recommended option in Verdict, and &ldquo;No&rdquo; in Reasons and Socratic.
          If Reasons or Socratic participants often name an option, the advisor leaned in those modes; check the transcripts.
        </p>
        <table className="w-full text-left text-sm">
          <thead className="border-b text-xs uppercase text-gray-500">
            <tr><th className={th}>Mode</th><th className={th}>Answered</th><th className={th}>Correct</th><th className={th}>Said A</th><th className={th}>Said B</th><th className={th}>Said none</th><th className={th}>Unsure</th></tr>
          </thead>
          <tbody>
            {MODES.map((mode) => {
              const c = checkSummary(analysis, mode);
              return (
                <tr key={mode} className="border-b">
                  <td className="p-2 font-medium">{mode}</td>
                  <td className="p-2">{c.answered}</td>
                  <td className="p-2">{c.answered ? `${c.correct} of ${c.answered}` : "–"}</td>
                  <td className="p-2">{c.counts.A}</td><td className="p-2">{c.counts.B}</td><td className="p-2">{c.counts.none}</td><td className="p-2">{c.counts.unsure}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <section>
        <h2 className="text-lg font-semibold">Data checks</h2>
        <ul className="mt-2 list-disc space-y-2 pl-6 text-sm">
          <li>
            First answers (all modes): A {balance.A}, B {balance.B}.{" "}
            {lopsided
              ? <span className="font-medium text-red-700">Heavily one-sided: Verdict is nearly always pushing toward the same option, so recommendation direction is confounded with option content.</span>
              : <span className="text-gray-600">Verdict recommends the opposite of each first answer, so a roughly even split keeps the push from always going the same way.</span>}
          </li>
          <li>
            Rubric version{rubricVersions.length === 1 ? "" : "s"} used in scores: {rubricVersions.length ? rubricVersions.join(", ") : "none yet"} (current: {rubric.version}).{" "}
            {rubricVersions.length > 1 && <span className="font-medium text-red-700">Scores were given under more than one rubric version.</span>}
            {"placeholder" in rubric && rubric.placeholder ? <span className="font-medium text-red-700"> The rubric is still a placeholder; fix it before testing.</span> : null}
          </li>
        </ul>
      </section>
    </div>
  );
}
