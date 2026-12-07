import { readFileSync } from "node:fs";
import { config } from "./config.js";

/** Every template file and the values it may use. The wording lives in templates/*.txt. */
export const TEMPLATES = {
  question: ["subject", "source", "question", "options", "revealTime", "revealHours", "appLink"],
  answer: ["answer", "explanation", "appLink"],
  schedule: ["count", "date", "items"],
  "schedule-comment": ["url"],
  "schedule-item": ["number", "time", "subject", "minutes", "url"],
  reminder: ["minutesLeft", "subject", "date", "time", "url"],
  wrapup: ["total", "items"],
  "wrapup-item": ["subject", "participants"],
} as const;

export type TemplateName = keyof typeof TEMPLATES;

type Values<N extends TemplateName> = Record<(typeof TEMPLATES)[N][number], string>;

const PLACEHOLDER = /\{\{\s*([^{}]*?)\s*\}\}/g;

function read(name: TemplateName): string {
  const file = `${config.templatesDir}/${name}.txt`;
  const text = readFileSync(file, "utf8").replace(/\r\n/g, "\n");
  const allowed: readonly string[] = TEMPLATES[name];
  for (const [, key] of text.matchAll(PLACEHOLDER)) {
    if (!allowed.includes(key)) throw new Error(`${file}: unknown {{${key}}}. Use: ${allowed.join(", ")}`);
  }
  if (!text.trim()) throw new Error(`${file} is empty`);
  return text;
}

/** Fills a template. Read from disk every time, so edits apply to the next post. */
export function render<N extends TemplateName>(name: N, values: Values<N>): string {
  const lookup = values as Record<string, string>;
  return read(name)
    .split("\n")
    .flatMap((line) => {
      const keys = [...line.matchAll(PLACEHOLDER)].map((m) => m[1]);
      // "Practise here: {{appLink}}" says nothing without a link: drop the line.
      if (keys.length && keys.every((k) => !lookup[k])) return [];
      // One pass over the template, so a value containing {{...}} stays as it is.
      return [line.replace(PLACEHOLDER, (_, key: string) => lookup[key])];
    })
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Fails on a missing, empty or misspelled template before it can cost a post. */
export function checkTemplates() {
  (Object.keys(TEMPLATES) as TemplateName[]).forEach(read);
}
