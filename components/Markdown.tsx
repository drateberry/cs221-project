// Tiny Markdown renderer for study copy and advisor messages: headings, lists,
// paragraphs and **bold**. Renders React elements only (no raw HTML), so
// model output can't inject markup.
import { Fragment, type ReactNode } from "react";

function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") && part.length > 4 ? <strong key={i}>{part.slice(2, -2)}</strong> : <Fragment key={i}>{part}</Fragment>,
  );
}

export function Markdown({ text, className = "" }: { text: string; className?: string }) {
  const blocks = text.replace(/\r\n/g, "\n").trim().split(/\n{2,}/);
  return (
    <div className={`space-y-3 ${className}`}>
      {blocks.map((block, i) => {
        const lines = block.split("\n");
        const h = /^(#{1,3})\s+(.*)$/.exec(lines[0]);
        if (h && lines.length === 1) {
          const cls = h[1].length === 1 ? "text-xl font-semibold" : "text-lg font-semibold";
          return <h2 key={i} className={cls}>{inline(h[2])}</h2>;
        }
        if (lines.every((l) => /^\s*[-*]\s+/.test(l))) {
          return <ul key={i} className="list-disc space-y-1 pl-5">{lines.map((l, j) => <li key={j}>{inline(l.replace(/^\s*[-*]\s+/, ""))}</li>)}</ul>;
        }
        if (lines.every((l) => /^\s*\d+[.)]\s+/.test(l))) {
          return <ol key={i} className="list-decimal space-y-1 pl-5">{lines.map((l, j) => <li key={j}>{inline(l.replace(/^\s*\d+[.)]\s+/, ""))}</li>)}</ol>;
        }
        // A bold heading line followed by list items (the considerations format).
        if (lines.length > 1 && lines.slice(1).every((l) => /^\s*[-*]\s+/.test(l))) {
          return (
            <div key={i}>
              <p>{inline(lines[0])}</p>
              <ul className="mt-1 list-disc space-y-1 pl-5">{lines.slice(1).map((l, j) => <li key={j}>{inline(l.replace(/^\s*[-*]\s+/, ""))}</li>)}</ul>
            </div>
          );
        }
        return <p key={i}>{lines.map((l, j) => <Fragment key={j}>{j > 0 && <br />}{inline(l)}</Fragment>)}</p>;
      })}
    </div>
  );
}

/** Keeps or strips <!-- verdict-only --> sections of a copy file. Server-side only use. */
export function selectCopy(md: string, includeVerdictOnly: boolean): string {
  return md.replace(/<!-- verdict-only -->([\s\S]*?)<!-- \/verdict-only -->/g, (_, inner: string) => (includeVerdictOnly ? inner : ""));
}

/** Fills {name} placeholders in study copy, e.g. {advisor}. Unknown names are left as written. */
export function fillCopy(md: string, values: Record<string, string | number>): string {
  return md.replace(/\{(\w+)\}/g, (whole, key: string) => (key in values ? String(values[key]) : whole));
}
