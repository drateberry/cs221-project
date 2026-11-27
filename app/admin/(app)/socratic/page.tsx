import Link from "next/link";
import { connection } from "next/server";
import { requireAdmin } from "@/lib/server/admin-auth";
import { dilemmaTitle, socraticAdvisorMessages } from "@/lib/server/admin-data";

export default async function SocraticReview() {
  await connection();
  await requireAdmin();
  const msgs = await socraticAdvisorMessages();
  return (
    <div>
      <h1 className="mb-2 text-xl font-semibold">Socratic review</h1>
      <p className="mb-4 text-sm text-gray-600">Every message the Socratic advisor sent ({msgs.length}), grouped by dilemma, with the participant&apos;s first and final answers, so you can check whether its questions lean toward one option. The first message per chat is the pre-written opening question.</p>
      <table className="w-full text-left text-sm">
        <thead className="border-b text-xs uppercase text-gray-500">
          <tr><th className="p-2">Dilemma</th><th className="p-2">Participant</th><th className="p-2">First→Final</th><th className="p-2">Message</th><th className="p-2">Version</th></tr>
        </thead>
        <tbody>
          {msgs.map((m) => (
            <tr key={m.id} className={`border-b align-top ${m.is_test ? "text-gray-400" : ""}`}>
              <td className="p-2">{dilemmaTitle(m.dilemma_id)}</td>
              <td className="p-2 font-mono"><Link className="underline" href={`/admin/participants/${m.code}`}>{m.code}</Link>{m.is_test ? " (test)" : ""}</td>
              <td className="p-2">{m.first_choice ?? "–"}→{m.final_choice ?? "–"}</td>
              <td className="p-2 whitespace-pre-wrap">{m.text}</td>
              <td className="p-2 text-xs text-gray-500">{m.prompt_version}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
