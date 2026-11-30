import { config } from "./config.js";
import { comments, meta, posts } from "./db.js";
import { fb } from "./facebook.js";
import { decideReply } from "./claude.js";
import { fetchQuizzes } from "./dailyQuiz.js";
import { buildPost, dueSlots, type Slot } from "./schedule.js";
import { correctLabel, formatReveal, loadQuestions, pickNext, formatQuizPost, type Question } from "./quiz.js";

const log = (...a: unknown[]) => console.log(new Date().toISOString(), ...a);
const message = (err: unknown) => (err instanceof Error ? err.message : String(err));

async function publish(slot: Slot, text: string, now: number, question?: Question) {
  const { id } = await fb.publishPost(text);
  posts.posted({
    slotKey: slot.key,
    kind: slot.kind,
    dueAt: slot.dueAt,
    postId: id,
    at: now,
    questionJson: question ? JSON.stringify(question) : undefined,
  });
  log(`Posted ${slot.key} as ${id}`);
}

const nextQuestion = () => pickNext(loadQuestions(), posts.usedQuestions());

/** Publishes at most one due post, oldest first, keeping a gap between posts. */
export async function publishDue(now = Math.floor(Date.now() / 1000)) {
  const startedAt = posts.startedAt(now);
  if (now - posts.lastPostedAt() < config.gapMinutes * 60) return;

  for (const slot of dueSlots(now, startedAt)) {
    if (posts.has(slot.key)) continue;
    try {
      if (slot.kind === "question") {
        const q = nextQuestion();
        await publish(slot, formatQuizPost(q, now), now, q);
        return;
      }
      const result = buildPost(slot.kind, await fetchQuizzes(slot.date), slot.date, now);
      if ("wait" in result) continue; // try again on the next tick
      if ("skip" in result) {
        posts.skipped(slot.key, slot.kind, slot.dueAt);
        log(`Skipped ${slot.key}: ${result.skip}`);
        continue;
      }
      await publish(slot, result.text, now);
      return;
    } catch (err) {
      // One failing slot must not block the others.
      log(`[${slot.key}]`, message(err));
    }
  }
}

/** Publishes a question immediately, outside the timetable (`npm run post-now`). */
export async function postQuestionNow(now = Math.floor(Date.now() / 1000)) {
  const q = nextQuestion();
  await publish(
    { key: `manual|${now}`, kind: "question", date: "", dueAt: now },
    formatQuizPost(q, now),
    now,
    q,
  );
}

export async function revealAnswers(now = Math.floor(Date.now() / 1000)) {
  for (const p of posts.dueForReveal(now - config.revealAfterHours * 3600)) {
    try {
      await fb.reply(p.post_id, formatReveal(JSON.parse(p.question_json)));
      posts.markRevealed(p.post_id);
      log(`Revealed answer on ${p.post_id}`);
    } catch (err) {
      log(`[reveal ${p.post_id}]`, message(err));
    }
  }
}

export async function pollComments() {
  const recent = await fb.recentPosts(config.postsToWatch);

  // First run: mark comments that already exist as seen, so we don't
  // answer weeks-old comments in one burst.
  if (!meta.has("seeded")) {
    let n = 0;
    for (const post of recent) {
      for (const c of await fb.comments(post.id)) {
        comments.insert({ id: c.id, postId: post.id, author: c.from?.name ?? "", message: c.message ?? "" });
        comments.update(c.id, "skipped", null, "existed before bot started");
        n++;
      }
    }
    log(`First run: marked ${n} existing comments as seen. New comments will be handled from now on.`);
    meta.set("seeded");
    return;
  }

  for (const post of recent) {
    const fresh = (await fb.comments(post.id)).filter(
      (c) => c.message && c.from?.id !== config.pageId && !comments.seen(c.id),
    );

    for (const c of fresh.reverse()) {
      const author = c.from?.name ?? "someone";
      comments.insert({ id: c.id, postId: post.id, author, message: c.message! });

      const quizRow = posts.questionByPostId(post.id);
      const q: Question | undefined = quizRow ? JSON.parse(quizRow.question_json) : undefined;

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
