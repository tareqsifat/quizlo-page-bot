import { config } from "./config.js";
import { fb } from "./facebook.js";
import { pollComments, postQuestionNow, postStoryNow, publishDue, revealAnswers } from "./jobs.js";
import { loadQuestions } from "./quiz.js";
import { checkTemplates } from "./templates.js";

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
  checkTemplates();
  console.log("✓ Post templates OK");
  const posts = await fb.recentPosts(1);
  console.log(`✓ Can read posts (${posts.length} found)`);
  process.exit(0);
}

if (args.includes("--post-now")) {
  await postQuestionNow();
  process.exit(0);
}

if (args.includes("--story-now")) {
  await postStoryNow();
  process.exit(0);
}

// Warn at start, but keep running: one broken template must not stop reveals and replies.
await safe("templates", async () => checkTemplates());

console.log(
  `Quizlo Page bot running. Mode: ${config.replyMode}. Times (Dhaka): questions ${config.questionTimes.join(", ")}, ` +
    `story ${config.storyTime}, schedule ${config.scheduleTime}, reminder ${config.reminderTime}, wrap-up ${config.wrapupTime}.`,
);

/** Runs a job now and then on a timer, never overlapping itself. */
async function every(minutes: number, job: () => Promise<void>) {
  let busy = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    await job();
    busy = false;
  };
  await tick();
  setInterval(tick, minutes * 60_000);
}

await every(1, async () => {
  await safe("posts", () => publishDue());
  await safe("reveal", () => revealAnswers());
});
if (config.replyMode !== "off") await every(config.pollMinutes, () => safe("comments", pollComments));
