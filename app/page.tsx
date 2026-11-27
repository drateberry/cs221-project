import Link from "next/link";
import { connection } from "next/server";
import { JoinForms } from "@/components/JoinForms";
import { currentParticipant } from "@/lib/server/session";

export default async function Home() {
  await connection();
  const p = await currentParticipant();
  return (
    <main className="mx-auto max-w-xl px-6 py-12">
      <h1 className="mb-8 text-2xl font-semibold">Decision study</h1>
      {p && p.step.kind !== "done" && (
        <p className="card mb-8">
          You have a study in progress. <Link className="font-medium underline" href="/study">Continue</Link>
        </p>
      )}
      <JoinForms />
    </main>
  );
}
