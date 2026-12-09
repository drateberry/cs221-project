// Pure validation for the study content files. Used by gen-content.ts at build
// time (so malformed content fails the build) and by unit tests.
// Kept free of path aliases and Node APIs so plain `node` can run it.

export type Dilemma = {
  id: string;
  version: string;
  placeholder?: boolean;
  title: string;
  scenario: string;
  optionA: string;
  optionB: string;
  considerationsA: string[];
  considerationsB: string[];
  recommendationA: string;
  recommendationB: string;
  socraticOpening: string;
  badOutcomeA: string;
  badOutcomeB: string;
};

export type Prompt = { version: string; template: string };

export type Criterion = { id: string; label: string; description: string; min: number; max: number };
export type Rubric = { version: string; placeholder?: boolean; criteria: Criterion[] };

export const MODES = ["verdict", "reasons", "socratic"] as const;
export const COPY_FILES = ["consent", "instructions", "chat", "debrief"] as const;

/** Variables a prompt template may use. Anything else is a typo and fails the build. */
export const PROMPT_VARS = [
  "advisorName",
  "scenario",
  "optionA",
  "optionB",
  "considerations",
  "recommendedLabel",
  "socraticOpening",
  "maxWords",
] as const;

const STRING_FIELDS = [
  "id",
  "version",
  "title",
  "scenario",
  "optionA",
  "optionB",
  "recommendationA",
  "recommendationB",
  "socraticOpening",
  "badOutcomeA",
  "badOutcomeB",
] as const;

function nonEmptyString(v: unknown): v is string {
  return typeof v === "string" && v.trim().length > 0;
}

export function validateDilemma(raw: unknown, fileId: string): Dilemma {
  const errs: string[] = [];
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    throw new Error(`dilemma ${fileId}: must be a JSON object`);
  }
  const d = raw as Record<string, unknown>;
  for (const f of STRING_FIELDS) if (!nonEmptyString(d[f])) errs.push(`"${f}" must be a non-empty string`);
  for (const f of ["considerationsA", "considerationsB"]) {
    const v = d[f];
    if (!Array.isArray(v) || v.length === 0 || !v.every(nonEmptyString)) {
      errs.push(`"${f}" must be a non-empty array of non-empty strings`);
    }
  }
  if (d.placeholder !== undefined && typeof d.placeholder !== "boolean") errs.push(`"placeholder" must be true or false`);
  if (nonEmptyString(d.id) && d.id !== fileId) errs.push(`"id" is "${d.id}" but the file is named ${fileId}.json`);
  if (nonEmptyString(d.id) && !/^[a-z0-9-]+$/.test(d.id)) errs.push(`"id" may only contain a-z, 0-9 and -`);
  const allowed = new Set<string>([...STRING_FIELDS, "considerationsA", "considerationsB", "placeholder"]);
  for (const k of Object.keys(d)) if (!allowed.has(k)) errs.push(`unknown field "${k}"`);
  if (errs.length) throw new Error(`dilemma ${fileId}: ${errs.join("; ")}`);
  return d as unknown as Dilemma;
}

export function parsePrompt(md: string, mode: string): Prompt {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/.exec(md);
  if (!m) throw new Error(`prompt ${mode}: must start with a --- front-matter block containing "version: ..."`);
  const version = /^version:\s*(\S.*)$/m.exec(m[1])?.[1]?.trim();
  if (!version) throw new Error(`prompt ${mode}: front matter needs "version: ..."`);
  const template = m[2].trim();
  if (!template) throw new Error(`prompt ${mode}: template is empty`);
  const used = [...template.matchAll(/\{\{\s*([^}]*?)\s*\}\}/g)].map((x) => x[1]);
  const unknown = used.filter((v) => !(PROMPT_VARS as readonly string[]).includes(v));
  if (unknown.length) throw new Error(`prompt ${mode}: unknown variable(s) ${unknown.map((u) => `{{${u}}}`).join(", ")}`);
  return { version, template };
}

export function validateRubric(raw: unknown): Rubric {
  const errs: string[] = [];
  const r = raw as Record<string, unknown>;
  if (typeof r !== "object" || r === null) throw new Error("rubric: must be a JSON object");
  if (!nonEmptyString(r.version)) errs.push(`"version" must be a non-empty string`);
  if (!Array.isArray(r.criteria) || r.criteria.length === 0) {
    errs.push(`"criteria" must be a non-empty array`);
  } else {
    const ids = new Set<string>();
    r.criteria.forEach((c: Record<string, unknown>, i: number) => {
      if (!nonEmptyString(c?.id) || !/^[a-z0-9_-]+$/.test(c.id as string)) errs.push(`criteria[${i}].id must be a simple id`);
      else if (ids.has(c.id as string)) errs.push(`criteria[${i}].id "${c.id}" is duplicated`);
      else ids.add(c.id as string);
      if (!nonEmptyString(c?.label)) errs.push(`criteria[${i}].label must be a non-empty string`);
      if (typeof c?.description !== "string") errs.push(`criteria[${i}].description must be a string`);
      if (!Number.isInteger(c?.min) || !Number.isInteger(c?.max) || (c.min as number) >= (c.max as number)) {
        errs.push(`criteria[${i}] needs integer min < max`);
      }
    });
  }
  if (errs.length) throw new Error(`rubric: ${errs.join("; ")}`);
  return r as unknown as Rubric;
}

export function validateCopy(md: string, name: string): string {
  if (!md.trim()) throw new Error(`copy ${name}: file is empty`);
  const opens = (md.match(/<!-- verdict-only -->/g) ?? []).length;
  const closes = (md.match(/<!-- \/verdict-only -->/g) ?? []).length;
  if (opens !== closes) throw new Error(`copy ${name}: unbalanced <!-- verdict-only --> markers`);
  return md;
}
