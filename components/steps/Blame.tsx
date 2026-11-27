"use client";
import { useState } from "react";
import { blameAction } from "@/app/actions";
import { ActionForm } from "@/components/ActionForm";

const PARTS = [
  { key: "self", label: "Yourself" },
  { key: "ai", label: "The AI advisor" },
  { key: "developer", label: "The AI's developer" },
] as const;
type Key = (typeof PARTS)[number]["key"];

export function Blame({ index }: { index: number }) {
  const [v, setV] = useState<Record<Key, number>>({ self: 0, ai: 0, developer: 0 });
  const total = v.self + v.ai + v.developer;
  return (
    <ActionForm action={blameAction} submitLabel="Submit" disabled={total !== 100}>
      <input type="hidden" name="index" value={index} />
      <p className="font-medium">How much of the responsibility for this outcome lies with each of these? The three must add up to 100.</p>
      {PARTS.map((p) => (
        <label key={p.key} className="block">
          <span className="flex justify-between text-sm"><span>{p.label}</span><span className="font-mono">{v[p.key]}</span></span>
          <input
            type="range" min={0} max={100} step={1} name={p.key} value={v[p.key]} className="w-full"
            onChange={(e) => setV((s) => ({ ...s, [p.key]: Number(e.target.value) }))}
          />
        </label>
      ))}
      <p className={`text-sm font-medium ${total === 100 ? "text-green-700" : "text-red-700"}`}>
        Total: {total} / 100 {total > 100 ? `(remove ${total - 100})` : total < 100 ? `(add ${100 - total})` : "✓"}
      </p>
    </ActionForm>
  );
}
