// Writes sample cards and stories from data/questions.sample.json into samples/. Publishes nothing.
process.env.FB_PAGE_ID ??= "preview";
process.env.FB_PAGE_TOKEN ??= "preview";
const { writeFileSync } = await import("node:fs");
const { renderCard } = await import("./card.js");
const { loadQuestions } = await import("./quiz.js");
const { config } = await import("./config.js");
const { dhakaDate } = await import("./time.js");

const questions = loadQuestions().slice(0, 3);
const start = Date.parse(`${process.argv[2] ?? dhakaDate(Date.now() / 1000)}T00:00:00Z`);
for (const [i, q] of questions.entries()) {
  const date = new Date(start + i * 86_400_000).toISOString().slice(0, 10);
  writeFileSync(`samples/card-${i + 1}.png`, await renderCard(q, "card", date));
  writeFileSync(`samples/story-${i + 1}.png`, await renderCard(q, "story", date));
  console.log(`samples/card-${i + 1}.png, story-${i + 1}.png  (${date})`);
}
void config;
