import { connection } from "next/server";
import { db } from "@/lib/env";

export default async function Home() {
  await connection(); // always render per request, never at build time
  const d = await db();
  const settings = await d
    .prepare("SELECT is_open, turn_limit FROM settings WHERE id = 1")
    .first<{ is_open: number; turn_limit: number }>();
  const { n } = (await d.prepare("SELECT COUNT(*) AS n FROM participants").first<{ n: number }>()) ?? { n: 0 };

  return (
    <main className="mx-auto max-w-xl p-8 font-sans">
      <h1 className="text-2xl font-semibold">Study prototype: skeleton</h1>
      <p className="mt-4 text-sm text-gray-600">Placeholder page (M0). The participant flow arrives in M1.</p>
      <ul className="mt-6 space-y-1 text-sm">
        <li>D1 connected: {settings ? "yes" : "no"}</li>
        <li>Study open: {settings?.is_open ? "yes" : "no"}</li>
        <li>Participants so far: {n}</li>
      </ul>
    </main>
  );
}
