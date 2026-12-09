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
  // "off"     = comments are not read at all and Claude is never called
  replyMode: (process.env.REPLY_MODE ?? "approve") as "approve" | "auto" | "off",
  claudeModel: process.env.CLAUDE_MODEL ?? "haiku",

  // All times are Asia/Dhaka, HH:MM. SCHEDULE_, REMINDER_, STORY_ and WRAPUP_TIME also take "off".
  questionTimes: (process.env.QUESTION_TIMES ?? "12:30").split(",").map((t) => t.trim()),
  scheduleTime: process.env.SCHEDULE_TIME ?? "17:00",
  reminderTime: process.env.REMINDER_TIME ?? "off",
  // The Facebook Story (a 24-hour image of today's question). Needs the question post to be out first.
  storyTime: process.env.STORY_TIME ?? "12:35",
  imageGenDir: process.env.IMAGE_GEN_DIR ?? "../quizlo-image-gen",
  wrapupTime: process.env.WRAPUP_TIME ?? "22:45",
  catchupHours: Number(process.env.CATCHUP_HOURS ?? 6),
  gapMinutes: Number(process.env.GAP_MINUTES ?? 5),

  quizApiBase: process.env.QUIZ_API_BASE ?? "https://quizlo-bd.com/api/v1",
  quizFirstId: Number(process.env.QUIZ_FIRST_ID ?? 33),
  examCode: process.env.EXAM_CODE ?? "BCS",
  wrapupMinParticipants: Number(process.env.WRAPUP_MIN_PARTICIPANTS ?? 10),

  revealAfterHours: Number(process.env.REVEAL_AFTER_HOURS ?? 8),
  pollMinutes: Number(process.env.POLL_MINUTES ?? 3),
  postsToWatch: Number(process.env.POSTS_TO_WATCH ?? 10),

  // Attach the question card image to the feed post ("off" posts text only).
  cardInPost: (process.env.CARD_IN_POST ?? "on") !== "off",
  // Question card options: "auto" uses a 2x2 grid when they all fit, else one per line.
  cardOptions: (process.env.CARD_OPTIONS ?? "auto") as "auto" | "list" | "grid",

  appLink: process.env.APP_LINK ?? "",
  templatesDir: process.env.TEMPLATES_DIR ?? "templates",
  questionsFile: process.env.QUESTIONS_FILE ?? "data/questions.json",
  dbFile: process.env.DB_FILE ?? "data/bot.sqlite",
};

const optionalTimes = [config.scheduleTime, config.reminderTime, config.wrapupTime, config.storyTime].filter((t) => t !== "off");
for (const t of [...config.questionTimes, ...optionalTimes]) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(t)) throw new Error(`Bad time "${t}" in .env (use HH:MM, 24-hour)`);
}

if (!["auto", "list", "grid"].includes(config.cardOptions)) throw new Error(`CARD_OPTIONS must be "auto", "list" or "grid"`);

if (!["approve", "auto", "off"].includes(config.replyMode)) {
  throw new Error(`REPLY_MODE must be "approve", "auto" or "off"`);
}
