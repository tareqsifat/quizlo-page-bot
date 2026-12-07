// Draws the schedule picture in both styles, without publishing anything.
//   npm run schedule-image [YYYY-MM-DD] [output folder]
// Uses the date's real quizzes when the site has them, otherwise five example quizzes.
import { mkdirSync, writeFileSync } from "node:fs";
import { fetchQuizzes } from "./dailyQuiz.js";
import { renderScheduleImage, scheduleStyle, type ScheduleRow, type ScheduleStyle } from "./scheduleImage.js";
import { bnTime, dhakaDate, dhakaUnix } from "./time.js";

const date = process.argv[2] ?? dhakaDate(Date.now() / 1000);
const out = process.argv[3] ?? "samples";

let rows: ScheduleRow[] = [];
try {
  rows = (await fetchQuizzes(date, false)).map((q) => ({ time: bnTime(q.startsAt), subject: q.subject, minutes: q.minutes }));
} catch (err) {
  console.log(`Could not read quizzes (${err instanceof Error ? err.message : err}).`);
}
if (rows.length === 0) {
  console.log("Using example quizzes.");
  rows = [
    ["20:00", "মানসিক দক্ষতা"],
    ["20:30", "ভূগোল, পরিবেশ ও দুর্যোগ ব্যবস্থাপনা"],
    ["21:00", "আন্তর্জাতিক বিষয়াবলি"],
    ["21:30", "নৈতিকতা, মূল্যবোধ ও সুশাসন"],
    ["22:00", "ইংরেজি ব্যাকরণ"],
  ].map(([t, subject]) => ({ time: bnTime(dhakaUnix(date, t)), subject, minutes: 20 }));
}

mkdirSync(out, { recursive: true });
for (const style of ["navy", "cream"] as ScheduleStyle[]) {
  writeFileSync(`${out}/schedule-${style}.png`, await renderScheduleImage(rows, style));
}
console.log(`${rows.length} quiz(zes) drawn into ${out}/. ${date} uses the "${scheduleStyle(date)}" style.`);
process.exit(0);
