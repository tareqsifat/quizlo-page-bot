import { readFileSync } from "node:fs";
import { config } from "./config.js";
import { render } from "./templates.js";
import { bn, bnTime, dhakaDate } from "./time.js";

export interface Question {
  question: string;
  options: string[]; // 4 options
  answer: number; // 0-based index into options
  explanation?: string;
  source?: string; // e.g. "৪৫তম বিসিএস প্রিলি"
  subject?: string;
}

const LABELS = ["ক", "খ", "গ", "ঘ", "ঙ"];

export function loadQuestions(): Question[] {
  const raw = JSON.parse(readFileSync(config.questionsFile, "utf8"));
  if (!Array.isArray(raw) || raw.length === 0) throw new Error(`${config.questionsFile} has no questions`);
  raw.forEach((q: Question, i: number) => {
    if (!q.question || !Array.isArray(q.options) || q.options.length < 2 || !(q.answer in q.options)) {
      throw new Error(`Question #${i} in ${config.questionsFile} is malformed`);
    }
  });
  return raw;
}

/** A random unused question, from a different subject than the last one when possible. */
export function pickNext(questions: Question[], used: { question: string; subject?: string }[]): Question {
  const usedSet = new Set(used.map((q) => q.question));
  const unused = questions.filter((q) => !usedSet.has(q.question));
  if (unused.length === 0) throw new Error("All questions have been posted. Add more to the questions file.");
  const lastSubject = used.at(-1)?.subject;
  const other = lastSubject ? unused.filter((q) => q.subject !== lastSubject) : [];
  const pool = other.length ? other : unused;
  return pool[Math.floor(Math.random() * pool.length)];
}

export function correctLabel(q: Question): string {
  return `${LABELS[q.answer]}) ${q.options[q.answer]}`;
}

/** The question post. `postedAt` fixes the time the answer is promised for. */
export function formatQuizPost(q: Question, postedAt: number, revealHours = config.revealAfterHours): string {
  const revealAt = postedAt + revealHours * 3600;
  const tomorrow = dhakaDate(revealAt) === dhakaDate(postedAt) ? "" : "আগামীকাল ";
  return render("question", {
    subject: q.subject || "বিসিএস প্রস্তুতি",
    source: q.source ?? "",
    question: q.question,
    options: q.options.map((o, i) => `${LABELS[i]}) ${o}`).join("\n"),
    revealTime: `${tomorrow}${bnTime(revealAt)}`,
    revealHours: bn(revealHours),
    appLink: config.appLink,
  });
}

export function formatReveal(q: Question): string {
  return render("answer", { answer: correctLabel(q), explanation: q.explanation ?? "", appLink: config.appLink });
}
