import { readFileSync } from "node:fs";
import { config } from "./config.js";

export interface Question {
  question: string;
  options: string[]; // 4 options
  answer: number; // 0-based index into options
  explanation?: string;
  source?: string; // e.g. "৪৫তম বিসিএস প্রিলি"
}

const LABELS = ["ক", "খ", "গ", "ঘ", "ঙ"];
const bnDigits = (n: number) => String(n).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]);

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

export function pickNext(questions: Question[], used: number[]): number {
  const usedSet = new Set(used);
  const unused = questions.map((_, i) => i).filter((i) => !usedSet.has(i));
  if (unused.length === 0) throw new Error("All questions have been posted. Add more to the questions file.");
  return unused[Math.floor(Math.random() * unused.length)];
}

export function correctLabel(q: Question): string {
  return `${LABELS[q.answer]}) ${q.options[q.answer]}`;
}

export function formatQuizPost(q: Question, revealHours: number): string {
  const opts = q.options.map((o, i) => `${LABELS[i]}) ${o}`).join("\n");
  return [
    `📝 আজকের প্রশ্ন${q.source ? ` (${q.source})` : ""}`,
    "",
    q.question,
    "",
    opts,
    "",
    `আপনার উত্তর কমেন্টে লিখুন। সঠিক উত্তর ${bnDigits(revealHours)} ঘণ্টা পরে কমেন্টে দেওয়া হবে।`,
    config.appLink ? `\nপ্রতিদিন এমন প্র্যাকটিস করতে: ${config.appLink}` : "",
  ]
    .join("\n")
    .trim();
}

export function formatReveal(q: Question): string {
  return [`✅ সঠিক উত্তর: ${correctLabel(q)}`, q.explanation ? `\n${q.explanation}` : "", "\nযারা ঠিক করেছেন, অভিনন্দন!"]
    .join("")
    .trim();
}
