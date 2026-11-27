"use client";
import { useActionState } from "react";
import { joinAction, resumeAction } from "@/app/actions";

export function JoinForms() {
  const [joinState, join, joining] = useActionState(joinAction, null);
  const [resumeState, resume, resuming] = useActionState(resumeAction, null);
  return (
    <div className="space-y-10">
      <form action={join} className="space-y-3">
        <h2 className="text-lg font-semibold">Start the study</h2>
        <label className="block text-sm" htmlFor="session">Session code (your instructor will give you this)</label>
        <input id="session" name="session" className="input" autoComplete="off" required />
        {joinState?.error && <p role="alert" className="text-sm text-red-700">{joinState.error}</p>}
        <button className="btn-primary" disabled={joining}>{joining ? "Starting…" : "Start"}</button>
      </form>
      <form action={resume} className="space-y-3 border-t pt-8">
        <h2 className="text-lg font-semibold">Already started?</h2>
        <label className="block text-sm" htmlFor="code">Your personal code</label>
        <input id="code" name="code" className="input font-mono uppercase" placeholder="ABC-DEF-GHJ" autoComplete="off" required />
        {resumeState?.error && <p role="alert" className="text-sm text-red-700">{resumeState.error}</p>}
        <button className="btn-secondary" disabled={resuming}>{resuming ? "Checking…" : "Continue where I left off"}</button>
      </form>
    </div>
  );
}
