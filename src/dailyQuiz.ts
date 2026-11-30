import { config } from "./config.js";
import { state } from "./db.js";
import { dhakaDate } from "./time.js";

export interface DailyQuiz {
  id: number;
  subject: string;
  startsAt: number; // unix seconds
  closesAt: number;
  minutes: number;
  participants: number;
  url: string;
}

const MAX_MISSING = 10; // this many absent IDs in a row means we are past the newest quiz

/**
 * The published quizzes of one Dhaka date, in start order. The public API has no
 * list, so walk the IDs upward from the oldest one that can still matter.
 */
export async function fetchQuizzes(date: string, remember = true): Promise<DailyQuiz[]> {
  const keepFrom = dhakaDate(Date.parse(`${date}T00:00:00+06:00`) / 1000 - 86400); // keep yesterday reachable
  let first = Math.max(Number(state.get("quiz_first_id") ?? 0), config.quizFirstId);
  let canAdvance = true;
  let missing = 0;
  const found: DailyQuiz[] = [];

  for (let id = first; missing < MAX_MISSING; id++) {
    const res = await fetch(`${config.quizApiBase}/daily-quiz/shared/${id}`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(20_000),
    });
    if (res.status === 404) {
      missing++;
      continue;
    }
    if (!res.ok) throw new Error(`Quiz API returned ${res.status} for quiz ${id}`);
    missing = 0;
    const { data } = (await res.json()) as any;
    const q = data.quiz;

    if (canAdvance && q.quiz_date < keepFrom) first = id + 1;
    else canAdvance = false;

    if (q.quiz_date !== date || data.exam_type?.code !== config.examCode || !q.share_url) continue;
    found.push({
      id: q.id,
      subject: q.subject?.title_bn || q.subject?.title || "মিশ্র কুইজ",
      startsAt: Date.parse(q.starts_at) / 1000,
      closesAt: Date.parse(q.closes_at) / 1000,
      minutes: q.duration_minutes,
      participants: data.participants ?? 0,
      url: q.share_url,
    });
  }

  if (remember) state.set("quiz_first_id", String(first));
  return found.sort((a, b) => a.startsAt - b.startsAt);
}
