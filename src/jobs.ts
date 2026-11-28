import { config } from "./config.js";
import { comments, quizPosts } from "./db.js";
import { fb } from "./facebook.js";
import { decideReply } from "./claude.js";
import { correctLabel, formatQuizPost, formatReveal, loadQuestions, pickNext } from "./quiz.js";

const log = (...a: unknown[]) => console.log(new Date().toISOString(), ...a);

/** Current date and HH:MM in Asia/Dhaka. */
export function dhakaNow() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)!.value;
  return { date: `${get("year")}-${get("month")}-${get("day")}`, time: `${get("hour")}:${get("minute")}` };
}

export async function postDailyQuiz(force = false) {
  const { date, time } = dhakaNow();
  if (quizPosts.forDate(date)) return; // already posted today
  if (!force && time < config.postTime) return;

  const questions = loadQuestions();
  const idx = pickNext(questions, quizPosts.usedIndexes());
  const { id } = await fb.publishPost(formatQuizPost(questions[idx], config.revealAfterHours));
  quizPosts.insert(id, idx, date);
  log(`Posted quiz #${idx} as ${id}`);
}

export async function revealAnswers() {
  const questions = loadQuestions();
  for (const p of quizPosts.dueForReveal(config.revealAfterHours)) {
    await fb.reply(p.post_id, formatReveal(questions[p.question_idx]));
    quizPosts.markRevealed(p.post_id);
    log(`Revealed answer on ${p.post_id}`);
  }
}

export async function pollComments() {
  const questions = loadQuestions();
  const posts = await fb.recentPosts(config.postsToWatch);

  // First run: mark comments that already exist as seen, so we don't
  // answer weeks-old comments in one burst.
  if (comments.count() === 0) {
    let n = 0;
    for (const post of posts) {
      for (const c of await fb.comments(post.id)) {
        comments.insert({ id: c.id, postId: post.id, author: c.from?.name ?? "", message: c.message ?? "" });
        comments.update(c.id, "skipped", null, "existed before bot started");
        n++;
      }
    }
    log(`First run: marked ${n} existing comments as seen. New comments will be handled from now on.`);
    if (n > 0) return;
  }

  for (const post of posts) {
    const fresh = (await fb.comments(post.id)).filter(
      (c) => c.message && c.from?.id !== config.pageId && !comments.seen(c.id),
    );

    for (const c of fresh.reverse()) {
      const author = c.from?.name ?? "someone";
      comments.insert({ id: c.id, postId: post.id, author, message: c.message! });

      const quizRow = quizPosts.byPostId(post.id);
      const q = quizRow ? questions[quizRow.question_idx] : undefined;

      try {
        const d = await decideReply({
          postText: post.message ?? "",
          comment: c.message!,
          author,
          quiz: q && quizRow
            ? { answerRevealed: !!quizRow.revealed, correct: correctLabel(q), explanation: q.explanation }
            : undefined,
        });

        if (d.action === "skip") {
          comments.update(c.id, "skipped", null, d.reason);
        } else if (d.action === "flag") {
          comments.update(c.id, "flagged", d.reply || null, d.reason);
          log(`FLAGGED for you: "${c.message}" (${d.reason})`);
        } else if (config.replyMode === "auto") {
          await fb.reply(c.id, d.reply);
          comments.update(c.id, "replied", d.reply, d.reason);
          log(`Replied to ${author}: ${d.reply}`);
        } else {
          comments.update(c.id, "pending", d.reply, d.reason);
          log(`Draft ready for ${author} (run: npm run review)`);
        }
      } catch (err) {
        comments.update(c.id, "error", null, String(err));
        log(`Error on comment ${c.id}:`, err);
      }
    }
  }
}
