import "dotenv/config";

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing ${name} in .env`);
  return v;
}

export const config = {
  pageId: required("FB_PAGE_ID"),
  pageToken: required("FB_PAGE_TOKEN"),
  graphVersion: process.env.FB_GRAPH_VERSION ?? "v23.0",

  // "approve" = Claude drafts, you approve with `npm run review`
  // "auto"    = Claude replies directly (switch only after you trust it)
  replyMode: (process.env.REPLY_MODE ?? "approve") as "approve" | "auto",
  claudeModel: process.env.CLAUDE_MODEL ?? "haiku",

  postTime: process.env.DAILY_POST_TIME ?? "20:00", // Asia/Dhaka, HH:MM
  revealAfterHours: Number(process.env.REVEAL_AFTER_HOURS ?? 3),
  pollMinutes: Number(process.env.POLL_MINUTES ?? 3),
  postsToWatch: Number(process.env.POSTS_TO_WATCH ?? 10),

  appLink: process.env.APP_LINK ?? "",
  questionsFile: process.env.QUESTIONS_FILE ?? "data/questions.json",
  dbFile: process.env.DB_FILE ?? "data/bot.sqlite",
};

if (!["approve", "auto"].includes(config.replyMode)) {
  throw new Error(`REPLY_MODE must be "approve" or "auto"`);
}
