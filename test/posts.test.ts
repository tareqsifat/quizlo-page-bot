import assert from "node:assert/strict";
import { cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";

// Set before the imports below read the configuration; never the real Page or token.
const dir = mkdtempSync(join(tmpdir(), "bot-templates-"));
cpSync("templates", dir, { recursive: true });
Object.assign(process.env, {
  FB_PAGE_ID: "test",
  FB_PAGE_TOKEN: "test",
  TEMPLATES_DIR: dir,
  APP_LINK: "https://example.test",
  QUESTION_TIMES: "12:30",
  SCHEDULE_TIME: "17:00",
  REMINDER_TIME: "off",
  WRAPUP_TIME: "22:45",
  STORY_TIME: "12:35",
  REVEAL_AFTER_HOURS: "8",
});
const { formatQuizPost, formatReveal } = await import("../src/quiz.js");
const { buildPost, slotsFor } = await import("../src/schedule.js");
const { checkTemplates, render } = await import("../src/templates.js");
const { bnTime, dhakaUnix } = await import("../src/time.js");

after(() => rmSync(dir, { recursive: true, force: true }));

const q = { question: "প্রশ্ন {{answer}}?", options: ["ক১", "খ১", "গ১", "ঘ১"], answer: 2, subject: "বাংলা সাহিত্য" };
const noon = dhakaUnix("2026-11-30", "12:30");

test("the question promises the reveal time and carries no link or answer", () => {
  const text = formatQuizPost(q, noon);
  assert.ok(text.startsWith("🧠 বাংলা সাহিত্য: পারবেন?"));
  assert.ok(text.includes("সঠিক উত্তর রাত ৮:৩০টায়।"));
  assert.ok(text.includes("প্রশ্ন {{answer}}?"), "question text is not treated as a placeholder");
  assert.ok(!text.includes("example.test") && !text.includes("✅"));
  assert.ok(formatQuizPost(q, dhakaUnix("2026-11-30", "18:00")).includes("আগামীকাল রাত ২টায়"));
});

test("the answer drops an empty explanation line and carries the link", () => {
  const text = formatReveal(q);
  assert.equal(text.split("\n")[0], "✅ সঠিক উত্তর: গ) গ১");
  assert.ok(!text.includes("\n\n\n") && text.includes("https://example.test"));
  assert.ok(formatReveal({ ...q, explanation: "কারণ" }).includes("কারণ"));
});

test("the schedule lists only quizzes still to start", () => {
  const quiz = (time: string, subject: string) => ({
    id: 1, subject, startsAt: dhakaUnix("2026-11-30", time), closesAt: dhakaUnix("2026-11-30", time) + 1200,
    minutes: 20, participants: 0, url: `https://example.test/${subject}`,
  });
  const built = buildPost("schedule", [quiz("16:00", "পুরনো"), quiz("21:00", "গণিত")], "2026-11-30", dhakaUnix("2026-11-30", "17:00"));
  assert.ok("text" in built);
  assert.ok(built.text.startsWith("🎯 আজ রাতে ১টি"));
  assert.ok(built.text.includes("রাত ৯টা · গণিত · ২০ মিনিট") && !built.text.includes("পুরনো"));
});

test("a switched-off slot is not scheduled", () => {
  assert.deepEqual(slotsFor("2026-11-30").map((s) => s.kind), ["question", "story", "schedule", "wrapup"]);
});

test("times drop :00", () => {
  assert.equal(bnTime(dhakaUnix("2026-11-30", "21:00")), "রাত ৯টা");
  assert.equal(bnTime(dhakaUnix("2026-11-30", "21:30")), "রাত ৯:৩০টা");
});

test("an edited template applies at once and a typo is refused", () => {
  writeFileSync(join(dir, "wrapup-item.txt"), "{{participants}} - {{subject}}\n");
  assert.equal(render("wrapup-item", { subject: "x", participants: "৫" }), "৫ - x");
  writeFileSync(join(dir, "answer.txt"), "{{anwser}}");
  assert.throws(() => checkTemplates(), /unknown \{\{anwser\}\}/);
});

test("the paper photo rotates every day and never repeats on consecutive days", async () => {
  const { paperPhotos, photoFor } = await import("../src/card.js");
  const photos = paperPhotos();
  assert.equal(photos.length, 3);
  const days = ["2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12"];
  const picked = days.map((d) => photoFor(d, photos));
  assert.equal(new Set(picked.slice(0, 3)).size, 3, "three days use all three photos");
  assert.equal(picked[3], picked[0], "the fourth day starts over");
});

test("options use a 2x2 grid only when the widest fits in half the width", async () => {
  const { chooseLayout } = await import("../src/card.js");
  assert.equal(chooseLayout([200, 210, 190, 220], 600, 40), "grid"); // 220 <= 280
  assert.equal(chooseLayout([200, 281, 190, 220], 600, 40), "list"); // 281 > 280
  assert.equal(chooseLayout([100, 100, 100], 600, 40), "list", "only four options are gridded");
});
