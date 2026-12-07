import { config } from "./config.js";
import type { DailyQuiz } from "./dailyQuiz.js";
import { render } from "./templates.js";
import type { ScheduleRow } from "./scheduleImage.js";
import { bn, bnTime, dhakaDate, dhakaUnix } from "./time.js";

export type Kind = "question" | "schedule" | "reminder" | "wrapup" | "story";

export interface Slot {
  key: string;
  kind: Kind;
  date: string; // Dhaka date the slot belongs to
  dueAt: number;
}

export function slotsFor(date: string): Slot[] {
  const times: [Kind, string][] = [
    ...config.questionTimes.map((t): [Kind, string] => ["question", t]),
    ["story", config.storyTime],
    ["schedule", config.scheduleTime],
    ["reminder", config.reminderTime],
    ["wrapup", config.wrapupTime],
  ];
  return times
    .filter(([, t]) => t !== "off")
    .map(([kind, t]) => ({ key: `${date}|${kind}|${t}`, kind, date, dueAt: dhakaUnix(date, t) }))
    .sort((a, b) => a.dueAt - b.dueAt);
}

/** Slots that are due, recent enough to still publish, and not older than the bot's first run. */
export function dueSlots(now: number, startedAt: number): Slot[] {
  return [dhakaDate(now - 86400), dhakaDate(now)]
    .flatMap(slotsFor)
    .filter((s) => s.dueAt <= now && s.dueAt >= startedAt && now - s.dueAt <= config.catchupHours * 3600);
}

/** A post to publish. `image` and `comment` are set for the schedule: a picture, then the link as the first comment. */
export type Built = { text: string; image?: { rows: ScheduleRow[] }; comment?: string } | { wait: string } | { skip: string };

/** The text of a daily quiz post, or why there is none (yet). */
export function buildPost(kind: Exclude<Kind, "question" | "story">, quizzes: DailyQuiz[], date: string, now: number): Built {
  if (quizzes.length === 0) return { wait: "no quizzes published for this date yet" };

  if (kind === "schedule") {
    const upcoming = quizzes.filter((q) => q.startsAt > now);
    return upcoming.length ? formatSchedule(upcoming, date) : { skip: "every quiz has already started" };
  }
  if (kind === "reminder") {
    const first = quizzes[0];
    return first.startsAt - now >= 60
      ? { text: formatReminder(first, date, now) }
      : { skip: "the first quiz has already started" };
  }
  if (quizzes.some((q) => q.closesAt > now)) return { wait: "quizzes are still open" };
  const total = quizzes.reduce((n, q) => n + q.participants, 0);
  return total >= config.wrapupMinParticipants
    ? { text: formatWrapup(quizzes) }
    : { skip: `only ${total} participations` };
}

const MONTHS = ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"];
const bnDate = (date: string) => `${bn(Number(date.slice(8)))} ${MONTHS[Number(date.slice(5, 7)) - 1]}`;

function formatSchedule(quizzes: DailyQuiz[], date: string): Extract<Built, { text: string }> {
  const items = quizzes.map((q, i) =>
    render("schedule-item", {
      number: bn(i + 1),
      time: bnTime(q.startsAt),
      subject: q.subject,
      minutes: bn(q.minutes),
      url: q.url,
    }),
  );
  return {
    text: render("schedule", { count: bn(quizzes.length), date: bnDate(date), items: items.join("\n") }),
    // The picture lists the same quizzes, in the same order, as the text.
    image: { rows: quizzes.map((q) => ({ time: bnTime(q.startsAt), subject: q.subject, minutes: q.minutes })) },
    comment: render("schedule-comment", { url: config.scheduleLink }),
  };
}

function formatReminder(q: DailyQuiz, date: string, now: number): string {
  return render("reminder", {
    minutesLeft: bn(Math.round((q.startsAt - now) / 60)),
    subject: q.subject,
    date: bnDate(date),
    time: bnTime(q.startsAt),
    url: q.url,
  });
}

function formatWrapup(quizzes: DailyQuiz[]): string {
  const played = quizzes.filter((q) => q.participants > 0);
  const items = played.map((q) => render("wrapup-item", { subject: q.subject, participants: bn(q.participants) }));
  const total = played.reduce((n, q) => n + q.participants, 0);
  return render("wrapup", { total: bn(total), items: items.join("\n") });
}
