"use client";
import { useRef, useState, useTransition } from "react";
import { sendChatAction, endChatAction } from "@/app/actions";
import { Markdown } from "@/components/Markdown";
import { ActionForm } from "@/components/ActionForm";

type Msg = { role: "advisor" | "participant"; text: string };

export function Chat(props: {
  index: number;
  advisorName: string;
  initialMessages: Msg[];
  turnsUsed: number;
  turnLimit: number;
}) {
  const [messages, setMessages] = useState<Msg[]>(props.initialMessages);
  const [turnsUsed, setTurnsUsed] = useState(props.turnsUsed);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const bottom = useRef<HTMLDivElement>(null);

  const left = props.turnLimit - turnsUsed;
  const canSend = left > 0 && !pending;
  const canFinish = turnsUsed > 0 && !pending;

  function send() {
    const text = draft.trim();
    if (!text || !canSend) return;
    setError(null);
    setMessages((m) => [...m, { role: "participant", text }]);
    setDraft("");
    startTransition(async () => {
      const r = await sendChatAction(props.index, text);
      if (r.reply) {
        setMessages((m) => [...m, { role: "advisor", text: r.reply! }]);
        setTurnsUsed((n) => n + 1);
      } else {
        setMessages((m) => m.slice(0, -1)); // the message wasn't kept; let them resend
        setDraft(text);
        setError(r.error ?? "Something went wrong.");
      }
      setTimeout(() => bottom.current?.scrollIntoView({ behavior: "smooth" }), 50);
    });
  }

  return (
    <div className="space-y-4">
      <div className="space-y-3">
        {messages.map((m, i) => (
          <div key={i} className={m.role === "advisor" ? "card" : "ml-10 rounded-lg bg-gray-900 p-4 text-white"}>
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide opacity-60">{m.role === "advisor" ? props.advisorName : "You"}</p>
            <Markdown text={m.text} />
          </div>
        ))}
        {pending && <p className="card animate-pulse text-sm text-gray-500">{props.advisorName} is typing…</p>}
        <div ref={bottom} />
      </div>

      {error && <p role="alert" className="rounded bg-red-50 p-3 text-sm text-red-800">{error}</p>}

      {left > 0 ? (
        <div className="space-y-2">
          <textarea
            className="input min-h-24"
            value={draft}
            maxLength={2000}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
            placeholder={`Ask ${props.advisorName} a question or share your thinking about the situation…`}
            disabled={pending}
          />
          <div className="flex items-center justify-between text-sm text-gray-600">
            <span>{left} message{left === 1 ? "" : "s"} left</span>
            <button type="button" className="btn-secondary" onClick={send} disabled={!canSend || !draft.trim()}>Send</button>
          </div>
        </div>
      ) : (
        <p className="text-sm text-gray-600">You&apos;ve used all your messages.</p>
      )}

      <div className="border-t pt-4">
        {turnsUsed === 0 && <p className="mb-2 text-sm text-gray-600">Send at least one message before moving on.</p>}
        <ActionForm action={endChatAction} submitLabel="I'm ready to decide" disabled={!canFinish}>
          <input type="hidden" name="index" value={props.index} />
        </ActionForm>
      </div>
    </div>
  );
}
