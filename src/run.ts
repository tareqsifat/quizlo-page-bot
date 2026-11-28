import { config } from "./config.js";
import { fb } from "./facebook.js";
import { pollComments, postDailyQuiz, revealAnswers } from "./jobs.js";
import { loadQuestions } from "./quiz.js";

const args = process.argv.slice(2);

async function safe(name: string, fn: () => Promise<void>) {
  try {
    await fn();
  } catch (err) {
    console.error(new Date().toISOString(), `[${name}]`, err instanceof Error ? err.message : err);
  }
}

if (args.includes("--check")) {
  const me = await fb.me();
  if (me.id !== config.pageId) {
    console.error(`Token belongs to "${me.name}" (${me.id}), not FB_PAGE_ID ${config.pageId}. Use a PAGE token.`);
    process.exit(1);
  }
  console.log(`✓ Page token OK: ${me.name}`);
  console.log(`✓ ${loadQuestions().length} questions loaded`);
  const posts = await fb.recentPosts(1);
  console.log(`✓ Can read posts (${posts.length} found)`);
  process.exit(0);
}

if (args.includes("--post-now")) {
  await postDailyQuiz(true);
  process.exit(0);
}

console.log(`Quizlo Page bot running. Mode: ${config.replyMode}. Daily quiz at ${config.postTime} (Dhaka).`);

let busy = false;
async function tick() {
  if (busy) return; // don't overlap slow runs
  busy = true;
  await safe("daily-quiz", () => postDailyQuiz());
  await safe("reveal", revealAnswers);
  await safe("comments", pollComments);
  busy = false;
}

await tick();
setInterval(tick, config.pollMinutes * 60_000);
