import Database from "better-sqlite3";
import { config } from "./config.js";

export const db = new Database(config.dbFile);
db.pragma("journal_mode = WAL");

db.exec(`
CREATE TABLE IF NOT EXISTS quiz_posts (
  post_id      TEXT PRIMARY KEY,
  question_idx INTEGER NOT NULL,
  post_date    TEXT NOT NULL UNIQUE,      -- YYYY-MM-DD (Dhaka), one quiz per day
  posted_at    INTEGER NOT NULL,          -- unix seconds
  revealed     INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS comments (
  comment_id   TEXT PRIMARY KEY,
  post_id      TEXT NOT NULL,
  author       TEXT,
  message      TEXT,
  status       TEXT NOT NULL,             -- pending | replied | skipped | flagged | rejected | error
  draft        TEXT,
  reason       TEXT,
  created_at   INTEGER NOT NULL,
  updated_at   INTEGER NOT NULL
);
`);

const now = () => Math.floor(Date.now() / 1000);

export const quizPosts = {
  forDate: (date: string) =>
    db.prepare("SELECT * FROM quiz_posts WHERE post_date = ?").get(date) as QuizPostRow | undefined,
  usedIndexes: () =>
    (db.prepare("SELECT question_idx FROM quiz_posts").all() as { question_idx: number }[]).map(
      (r) => r.question_idx,
    ),
  insert: (postId: string, idx: number, date: string) =>
    db
      .prepare("INSERT INTO quiz_posts (post_id, question_idx, post_date, posted_at) VALUES (?, ?, ?, ?)")
      .run(postId, idx, date, now()),
  dueForReveal: (afterHours: number) =>
    db
      .prepare("SELECT * FROM quiz_posts WHERE revealed = 0 AND posted_at <= ?")
      .all(now() - afterHours * 3600) as QuizPostRow[],
  byPostId: (postId: string) =>
    db.prepare("SELECT * FROM quiz_posts WHERE post_id = ?").get(postId) as QuizPostRow | undefined,
  markRevealed: (postId: string) =>
    db.prepare("UPDATE quiz_posts SET revealed = 1 WHERE post_id = ?").run(postId),
};

export const comments = {
  count: () => (db.prepare("SELECT COUNT(*) AS n FROM comments").get() as { n: number }).n,
  seen: (id: string) => !!db.prepare("SELECT 1 FROM comments WHERE comment_id = ?").get(id),
  insert: (c: { id: string; postId: string; author: string; message: string }) =>
    db
      .prepare(
        "INSERT OR IGNORE INTO comments (comment_id, post_id, author, message, status, created_at, updated_at) VALUES (?, ?, ?, ?, 'new', ?, ?)",
      )
      .run(c.id, c.postId, c.author, c.message, now(), now()),
  update: (id: string, status: string, draft?: string | null, reason?: string | null) =>
    db
      .prepare(
        "UPDATE comments SET status = ?, draft = COALESCE(?, draft), reason = COALESCE(?, reason), updated_at = ? WHERE comment_id = ?",
      )
      .run(status, draft ?? null, reason ?? null, now(), id),
  pending: () =>
    db
      .prepare("SELECT * FROM comments WHERE status IN ('pending','flagged') ORDER BY created_at")
      .all() as CommentRow[],
};

export interface QuizPostRow {
  post_id: string;
  question_idx: number;
  post_date: string;
  posted_at: number;
  revealed: number;
}

export interface CommentRow {
  comment_id: string;
  post_id: string;
  author: string;
  message: string;
  status: string;
  draft: string | null;
  reason: string | null;
}
