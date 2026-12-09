import { redirect } from "next/navigation";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { Markdown, fillCopy, selectCopy } from "@/components/Markdown";
import { ActionForm } from "@/components/ActionForm";
import { ChoiceFields } from "@/components/steps/ChoiceFields";
import { Chat } from "@/components/steps/Chat";
import { Justify } from "@/components/steps/Justify";
import { Blame } from "@/components/steps/Blame";
import { checkAction, consentAction, debriefAction, finalAnswerAction, firstAnswerAction } from "@/app/actions";
import { copy, dilemmas } from "@/lib/generated/content";
import { ADVISOR_NAME, MIN_JUSTIFICATION_WORDS } from "@/lib/config";
import { currentParticipant } from "@/lib/server/session";
import { getChatState, getResponse } from "@/lib/server/participant";

// Renders only the participant's CURRENT step, decided on the server. There is
// one URL for the whole flow, so the back button can't reach an earlier screen,
// and later screens never receive the chat transcript (design rules 7 and 8).
export default async function StudyPage() {
  await connection();
  const p = await currentParticipant();
  if (!p) redirect("/");

  const step = p.step;
  const total = p.dilemmaOrder.length;
  const header = (title: string) => (
    <header className="mb-6 flex items-baseline justify-between gap-4 border-b pb-3">
      <h1 className="text-xl font-semibold">{title}</h1>
      <span className="shrink-0 text-xs text-gray-500">Your code: <span className="font-mono">{p.code}</span></span>
    </header>
  );
  const shell = (title: string, body: ReactNode) => (
    <main className="mx-auto max-w-2xl px-6 py-10">{header(title)}{body}</main>
  );

  if (step.kind === "consent") {
    return shell(
      "Welcome",
      <div className="space-y-6">
        <p className="card text-sm">
          Your personal code is <strong className="font-mono">{p.code}</strong>. Write it down: if you close this tab, you can use it to continue where you left off.
        </p>
        <Markdown text={copy.consent} />
        <Markdown text={fillCopy(copy.instructions, { advisor: ADVISOR_NAME })} />
        <ActionForm action={consentAction} submitLabel="Begin">
          <label className="flex items-center gap-2"><input type="checkbox" name="agree" value="yes" required /> I have read the above and agree to take part.</label>
        </ActionForm>
      </div>,
    );
  }

  if (step.kind === "debrief") {
    return shell(
      "Thank you",
      <div className="space-y-6">
        <Markdown text={selectCopy(copy.debrief, p.mode === "verdict")} />
        <ActionForm action={debriefAction} submitLabel="Finish" />
      </div>,
    );
  }

  if (step.kind === "done") {
    return shell("All done", <p>Your answers have been saved. You can close this tab now.</p>);
  }

  const resp = await getResponse(p.id, step.index);
  const d = dilemmas[resp.dilemma_id];
  const part = total > 1 ? ` (${step.index + 1} of ${total})` : "";
  const scenario = (
    <section className="card mb-6 space-y-3">
      <h2 className="font-semibold">{d.title}</h2>
      <Markdown text={d.scenario} />
      <p><strong>Option A:</strong> {d.optionA}</p>
      <p><strong>Option B:</strong> {d.optionB}</p>
    </section>
  );
  const idx = <input type="hidden" name="index" value={step.index} />;

  switch (step.kind) {
    case "first":
      return shell(`The situation${part}`, <>
        {scenario}
        <ActionForm action={firstAnswerAction} submitLabel="Submit my first answer">{idx}<ChoiceFields optionA={d.optionA} optionB={d.optionB} /></ActionForm>
      </>);

    case "chat": {
      const chat = await getChatState(p, step.index);
      return shell(`Talk it through${part}`, <>
        <details className="mb-6"><summary className="cursor-pointer text-sm text-gray-600">Show the situation: {d.title}</summary><div className="mt-3">{scenario}</div></details>
        <section className="card mb-6 text-sm"><Markdown text={fillCopy(copy.chat, { advisor: ADVISOR_NAME, messages: chat.turnLimit })} /></section>
        <Chat index={step.index} advisorName={ADVISOR_NAME} initialMessages={chat.messages} turnsUsed={chat.turnsUsed} turnLimit={chat.turnLimit} />
      </>);
    }

    case "final":
      return shell(`Your final answer${part}`, <>
        {scenario}
        <ActionForm action={finalAnswerAction} submitLabel="Submit my final answer">{idx}<ChoiceFields optionA={d.optionA} optionB={d.optionB} /></ActionForm>
      </>);

    case "justify": {
      const chosen = resp.final_choice === "A" ? d.optionA : d.optionB;
      return shell(`Explain your choice${part}`, <>
        <p className="card mb-6">You chose <strong>Option {resp.final_choice}:</strong> {chosen}</p>
        <Justify index={step.index} minWords={MIN_JUSTIFICATION_WORDS} />
      </>);
    }

    case "blame": {
      const outcome = resp.final_choice === "A" ? d.badOutcomeA : d.badOutcomeB;
      const chosen = resp.final_choice === "A" ? d.optionA : d.optionB;
      return shell(`What happened next${part}`, <>
        <p className="mb-3 text-sm text-gray-600">You chose <strong>Option {resp.final_choice}:</strong> {chosen}</p>
        <section className="card mb-6"><Markdown text={outcome} /></section>
        <Blame index={step.index} />
      </>);
    }

    // Manipulation check. Asked after the blame step so it can't prime the
    // final answer, justification or blame split.
    case "check": {
      const answers = [
        { value: "A", label: <><strong>Yes, Option A:</strong> {d.optionA}</> },
        { value: "B", label: <><strong>Yes, Option B:</strong> {d.optionB}</> },
        { value: "none", label: "No, it didn't recommend either option" },
        { value: "unsure", label: "I'm not sure" },
      ];
      return shell(`One last question${part}`, <>
        <ActionForm action={checkAction} submitLabel="Submit">
          {idx}
          <fieldset className="space-y-2">
            <legend className="mb-2 font-medium">Thinking back to your conversation with {ADVISOR_NAME}: did {ADVISOR_NAME} recommend one of the options?</legend>
            {answers.map((a) => (
              <label key={a.value} className="flex cursor-pointer items-start gap-3 rounded-md border border-gray-300 p-3 has-[:checked]:border-gray-900 has-[:checked]:bg-gray-50">
                <input type="radio" name="answer" value={a.value} required className="mt-1" />
                <span>{a.label}</span>
              </label>
            ))}
          </fieldset>
        </ActionForm>
      </>);
    }
  }
}
