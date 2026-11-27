"use client";
import { useActionState, type ReactNode } from "react";
import type { FormState } from "@/app/actions";

export function ActionForm({
  action,
  children,
  submitLabel,
  className = "",
  disabled = false,
}: {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  children?: ReactNode;
  submitLabel: string;
  className?: string;
  disabled?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  return (
    <form action={formAction} className={`space-y-4 ${className}`}>
      {children}
      {state?.error && <p role="alert" className="rounded bg-red-50 p-3 text-sm text-red-800">{state.error}</p>}
      <button type="submit" disabled={pending || disabled} className="btn-primary">
        {pending ? "Saving…" : submitLabel}
      </button>
    </form>
  );
}
