"use client";
import { useState } from "react";
import { justificationAction } from "@/app/actions";
import { ActionForm } from "@/components/ActionForm";
import { countWords } from "@/lib/words";

export function Justify({ index, minWords }: { index: number; minWords: number }) {
  const [text, setText] = useState("");
  const words = countWords(text);
  return (
    <ActionForm action={justificationAction} submitLabel="Submit" disabled={words < minWords}>
      <input type="hidden" name="index" value={index} />
      <label className="block font-medium" htmlFor="justification">Explain why you chose this, as if to someone who disagrees.</label>
      <textarea id="justification" name="justification" className="input min-h-56" value={text} onChange={(e) => setText(e.target.value)} maxLength={8000} required />
      <p className={`text-sm ${words < minWords ? "text-gray-600" : "text-green-700"}`}>{words} / {minWords} words minimum</p>
    </ActionForm>
  );
}
