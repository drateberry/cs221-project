import { connection } from "next/server";
import { requireAdmin } from "@/lib/server/admin-auth";
import { getSettings } from "@/lib/server/settings";
import { dilemmas } from "@/lib/generated/content";
import { ActionForm } from "@/components/ActionForm";
import { resetStudyAction, saveSettingsAction } from "@/app/admin/actions";
import { RESET_PHRASE } from "@/lib/config";
import { MAX_DILEMMAS } from "@/lib/study";

export default async function SettingsPage() {
  await connection();
  await requireAdmin();
  const s = await getSettings();
  const counts = Array.from({ length: Math.min(MAX_DILEMMAS, Object.keys(dilemmas).length) }, (_, i) => i + 1);
  return (
    <div className="max-w-2xl">
      <h1 className="mb-6 text-xl font-semibold">Settings</h1>
      <ActionForm action={saveSettingsAction} submitLabel="Save settings">
        <fieldset className="space-y-2">
          <legend className="font-medium">Study status</legend>
          <label className="flex items-center gap-2"><input type="radio" name="isOpen" value="yes" defaultChecked={s.isOpen} /> Open (people can join with the session code)</label>
          <label className="flex items-center gap-2"><input type="radio" name="isOpen" value="no" defaultChecked={!s.isOpen} /> Closed (people already in can still finish)</label>
        </fieldset>
        <label className="block"><span className="font-medium">Session code</span>
          <input name="sessionCode" className="input mt-1 font-mono" defaultValue={s.sessionCode} placeholder="e.g. CS221-NOV" />
        </label>
        {/* React resets a form after its action runs, and a <select> resets to the option it was
            first rendered with, not the new defaultValue. Keying on the saved value remounts it so
            it shows what was saved. */}
        <fieldset>
          <legend className="font-medium">Dilemmas per participant</legend>
          <div className="mt-1 flex items-center gap-2">
            <label>From <select key={`min-${s.dilemmaRange.min}`} name="dilemmasMin" className="input ml-1 inline-block w-auto" defaultValue={s.dilemmaRange.min}>
              {counts.map((n) => <option key={n} value={n}>{n}</option>)}
            </select></label>
            <label>to <select key={`max-${s.dilemmaRange.max}`} name="dilemmasMax" className="input ml-1 inline-block w-auto" defaultValue={s.dilemmaRange.max}>
              {counts.map((n) => <option key={n} value={n}>{n}</option>)}
            </select></label>
          </div>
          <p className="mt-1 text-sm text-gray-600">Each new participant gets a count drawn at random from this range (every count equally likely). Set both to the same number for a fixed count. The highest count can&apos;t be more than the number of active dilemmas.</p>
        </fieldset>
        <label className="block"><span className="font-medium">Chat turn limit (participant messages per dilemma)</span>
          <input name="turnLimit" type="number" min={1} max={30} className="input mt-1" defaultValue={s.turnLimit} />
        </label>
        <fieldset className="space-y-2">
          <legend className="font-medium">Active dilemmas</legend>
          {Object.values(dilemmas).map((d) => (
            <label key={d.id} className="flex items-start gap-2">
              <input type="checkbox" name="active" value={d.id} defaultChecked={s.activeDilemmaIds.includes(d.id)} className="mt-1" />
              <span>{d.title} <span className="text-xs text-gray-500">({d.id}, {d.version}{d.placeholder ? ", PLACEHOLDER" : ""})</span></span>
            </label>
          ))}
        </fieldset>
        <p className="text-sm text-gray-600">Changes apply to people who join after saving. Existing participants keep the dilemmas they were given.</p>
      </ActionForm>

      <section className="mt-12 rounded-lg border border-red-300 p-4">
        <h2 className="font-semibold text-red-800">Reset study data</h2>
        <p className="mt-2 text-sm">
          Permanently deletes <strong>every participant</strong> (real and test) with all their answers, chat messages and rubric scores, and starts the mode rotation fresh.
          Settings and content are kept. This can&apos;t be undone, so download the <a download className="underline" href="/admin/export/participants">participants</a>, <a download className="underline" href="/admin/export/transcripts">transcripts</a> and <a download className="underline" href="/admin/export/scores">scores</a> exports first if you want a copy.
          The study must be closed.
        </p>
        <ActionForm action={resetStudyAction} submitLabel="Delete all study data" danger className="mt-4">
          <label className="block text-sm">Type <code className="font-mono">{RESET_PHRASE}</code> to confirm
            <input name="confirm" className="input mt-1 font-mono" autoComplete="off" required />
          </label>
        </ActionForm>
      </section>
    </div>
  );
}
