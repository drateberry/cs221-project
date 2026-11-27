import { connection } from "next/server";
import { requireAdmin } from "@/lib/server/admin-auth";
import { getSettings } from "@/lib/server/settings";
import { dilemmas } from "@/lib/generated/content";
import { ActionForm } from "@/components/ActionForm";
import { saveSettingsAction } from "@/app/admin/actions";

export default async function SettingsPage() {
  await connection();
  await requireAdmin();
  const s = await getSettings();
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
        <label className="block"><span className="font-medium">Dilemmas per participant</span>
          <select name="dilemmasPerParticipant" className="input mt-1" defaultValue={s.dilemmasPerParticipant}>
            {[1, 2, 3].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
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
    </div>
  );
}
