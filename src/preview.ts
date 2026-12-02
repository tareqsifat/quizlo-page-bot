// Shows today's timetable and post texts. Publishes nothing.
import { config } from "./config.js";
import { fetchQuizzes } from "./dailyQuiz.js";
import { formatQuizPost, formatReveal, loadQuestions } from "./quiz.js";
import { buildPost, slotsFor } from "./schedule.js";
import { checkTemplates } from "./templates.js";
import { bnTime, dhakaDate } from "./time.js";

checkTemplates();
const date = process.argv[2] ?? dhakaDate(Date.now() / 1000);
const quizzes = await fetchQuizzes(date, false);
const questions = loadQuestions();

console.log(`Preview for ${date}: ${quizzes.length} quiz(zes) found, ${questions.length} questions in the file.`);

for (const slot of slotsFor(date)) {
  console.log(`\n${"─".repeat(50)}\n${slot.key}  (${bnTime(slot.dueAt)})\n`);
  if (slot.kind === "question") {
    console.log("Sample only; the real post picks an unused question.\n");
    console.log(formatQuizPost(questions[0], slot.dueAt));
    console.log(`\n--- answer comment, ${config.revealAfterHours} hour(s) later ---\n`);
    console.log(formatReveal(questions[0]));
    continue;
  }
  if (slot.kind === "story") {
    console.log("(Story: today's question as a 1080x1920 image, posted after the question)");
    continue;
  }
  // The wrap-up is only built after the quizzes close, so preview it as of its own time.
  const result = buildPost(slot.kind, quizzes, date, slot.dueAt);
  console.log("text" in result ? result.text : `(no post: ${"skip" in result ? result.skip : result.wait})`);
}
process.exit(0);
