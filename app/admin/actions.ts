"use server";
import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { login, logout, requireAdmin } from "@/lib/server/admin-auth";
import { createTestParticipant, resetStudyData, saveScore, saveSettings, setTestFlag } from "@/lib/server/admin-data";
import { getSettings } from "@/lib/server/settings";
import { setParticipantCookie } from "@/lib/server/session";
import { dilemmas, rubric } from "@/lib/generated/content";
import { MAX_DILEMMAS, MODES, rangeProblem, type Mode } from "@/lib/study";
import { normalizeCode } from "@/lib/codes";
import type { FormState } from "@/app/actions";
import { RESET_PHRASE } from "@/lib/config";

export async function loginAction(_: FormState, form: FormData): Promise<FormState> {
  const r = await login(String(form.get("password") ?? ""));
  if (r.error) return { error: r.error };
  redirect("/admin");
}

export async function logoutAction() {
  await logout();
  redirect("/admin/login");
}

export async function saveSettingsAction(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const range = { min: Number(form.get("dilemmasMin")), max: Number(form.get("dilemmasMax")) };
  const turnLimit = Number(form.get("turnLimit"));
  const active = form.getAll("active").map(String).filter((id) => id in dilemmas);
  const isOpen = form.get("isOpen") === "yes";
  const sessionCode = String(form.get("sessionCode") ?? "").trim();
  if (!Number.isInteger(turnLimit) || turnLimit < 1 || turnLimit > 30) return { error: "Turn limit must be between 1 and 30." };
  if (sessionCode && !/^[A-Za-z0-9-]{4,32}$/.test(sessionCode)) return { error: "Session code: 4-32 letters, digits or dashes." };
  if (isOpen && !sessionCode) return { error: "Set a session code before opening the study." };
  const problem = rangeProblem(range, isOpen ? active.length : MAX_DILEMMAS);
  if (problem) return { error: isOpen ? `${problem} Activate more dilemmas or lower the count.` : problem };
  await saveSettings({ dilemmaRange: range, activeDilemmaIds: active, turnLimit, isOpen, sessionCode });
  refresh();
  return { message: "Settings saved." };
}

export async function setTestFlagAction(form: FormData) {
  await requireAdmin();
  const code = normalizeCode(String(form.get("code") ?? ""));
  if (code) await setTestFlag(code, form.get("isTest") === "yes");
  refresh();
}

/** Creates a test participant in the chosen mode and opens the study as them in this browser. */
export async function createTestParticipantAction(form: FormData) {
  await requireAdmin();
  const mode = String(form.get("mode")) as Mode;
  if (!(MODES as readonly string[]).includes(mode)) throw new Error("bad mode");
  const p = await createTestParticipant(mode);
  await setParticipantCookie(p.code);
  redirect("/study");
}

export async function setScorerAction(form: FormData) {
  await requireAdmin();
  const name = String(form.get("scorer") ?? "").trim().slice(0, 40);
  const jar = await cookies();
  if (name) jar.set("scorer", name, { httpOnly: true, sameSite: "strict", path: "/admin", secure: process.env.NODE_ENV === "production" });
  else jar.delete("scorer");
  refresh();
}

export async function scoreAction(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const scorer = (await cookies()).get("scorer")?.value;
  if (!scorer) return { error: "Enter your name first." };
  const responseId = Number(form.get("responseId"));
  const criteria: Record<string, number> = {};
  for (const c of rubric.criteria) criteria[c.id] = Number(form.get(`c_${c.id}`));
  try {
    const saved = await saveScore(scorer, responseId, criteria);
    if (!saved) return { error: "You've already scored this one (or it can't be scored)." };
  } catch (e) {
    return { error: (e as Error).message };
  }
  refresh();
  return null;
}

/** Deletes all participants, responses, messages and scores. Only while the study is closed. */
export async function resetStudyAction(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  if (String(form.get("confirm") ?? "").trim() !== RESET_PHRASE) return { error: `Type ${RESET_PHRASE} exactly to confirm.` };
  if ((await getSettings()).isOpen) return { error: "Close the study first (above), so nobody is mid-way through while you reset." };
  const n = await resetStudyData();
  refresh();
  return { message: `Deleted ${n} participant(s) and all their responses, messages and scores. The rotation starts fresh.` };
}
