import { config } from "./config.js";
import { comments, meta, posts } from "./db.js";
import { fb } from "./facebook.js";
import { decideReply } from "./claude.js";
import { renderStoryImage } from "./story.js";
import { renderScheduleImage, scheduleStyle } from "./scheduleImage.js";
import { fetchQuizzes } from "./dailyQuiz.js";
import { dhakaDate } from "./time.js";
import type { ScheduleRow } from "./scheduleImage.js";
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

/** The schedule: a picture of tonight's quizzes with the text as caption (plain text if the picture cannot be drawn), then the link as the first comment. */
async function publishScheduleWithImage(slot: Slot, post: { text: string; image?: { rows: ScheduleRow[] }; comment?: string }, now: number) {
  // A picture is a bonus, never a reason to miss the post: if it cannot be drawn, the text goes out alone.
  let png: Buffer | undefined;
  try {
    png = await renderScheduleImage(post.image!.rows, scheduleStyle(slot.date));
  } catch (err) {
    log(`[${slot.key}] picture not drawn, posting the text only: ${message(err)}`);
  }
  let id: string;
  if (png) {
    const r = await fb.publishPhoto(png, post.text);
    id = r.post_id ?? r.id;
  } else {
    id = (await fb.publishPost(post.text)).id;
  }
  posts.posted({ slotKey: slot.key, kind: slot.kind, dueAt: slot.dueAt, postId: id, at: now });
  log(`Posted ${slot.key} as ${id}`);
  for (let attempt = 1; post.comment; attempt++) {
    try {
      await fb.reply(id, post.comment);
      return;
    } catch (err) {
      log(`[${slot.key}] link comment failed (${attempt}/3): ${message(err)}`);
      if (attempt === 3) return log(`[${slot.key}] LINK NOT POSTED: add ${config.scheduleLink} as a comment on ${id} by hand`);
      await new Promise((r) => setTimeout(r, 2000 * attempt));
    }
  }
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
      if (slot.kind === "story") {
        const json = posts.questionOn(slot.date);
        if (!json) continue; // today's question is not out yet; try again on the next tick
        const { post_id } = await fb.publishStory(await renderStoryImage(JSON.parse(json)));
        posts.posted({ slotKey: slot.key, kind: slot.kind, dueAt: slot.dueAt, postId: post_id ?? "story", at: now });
        log(`Posted story ${slot.key} as ${post_id}`);
        return;
      }
      const result = buildPost(slot.kind, await fetchQuizzes(slot.date), slot.date, now);
      if ("wait" in result) continue; // try again on the next tick
      if ("skip" in result) {
        posts.skipped(slot.key, slot.kind, slot.dueAt);
        log(`Skipped ${slot.key}: ${result.skip}`);
        continue;
      }
      if (result.image) {
        await publishScheduleWithImage(slot, result, now);
        return;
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

/** Publishes today's question as a Story immediately (`npm run story-now`). */
export async function postStoryNow() {
  const json = posts.questionOn(dhakaDate(Date.now() / 1000));
  if (!json) throw new Error("No question has been posted today; run post-now first");
  const r = await fb.publishStory(await renderStoryImage(JSON.parse(json)));
  log(`Posted story as ${r.post_id}`);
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
