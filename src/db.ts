import Database from "better-sqlite3";
import { config } from "./config.js";

export const db = new Database(config.dbFile);
db.pragma("journal_mode = WAL");

db.exec(`
CREATE TABLE IF NOT EXISTS posts (
  slot_key      TEXT PRIMARY KEY,          -- one row per time slot, e.g. 2026-11-28|question|08:30
  kind          TEXT NOT NULL,             -- question | schedule | reminder | wrapup | start
  status        TEXT NOT NULL,             -- posted | skipped | start
  due_at        INTEGER NOT NULL,          -- unix seconds
  post_id       TEXT,
  question_json TEXT,                      -- the question as posted, so file edits can't change the answer
  posted_at     INTEGER,
  revealed      INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS state (key TEXT PRIMARY KEY, value TEXT NOT NULL);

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
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY);
`);

const now = () => Math.floor(Date.now() / 1000);

export const meta = {
  has: (key: string) => !!db.prepare("SELECT 1 FROM meta WHERE key = ?").get(key),
  set: (key: string) => db.prepare("INSERT OR IGNORE INTO meta (key) VALUES (?)").run(key),
};

export const state = {
  get: (key: string) =>
    (db.prepare("SELECT value FROM state WHERE key = ?").get(key) as { value: string } | undefined)?.value,
  set: (key: string, value: string) =>
    db.prepare("INSERT OR REPLACE INTO state (key, value) VALUES (?, ?)").run(key, value),
};

export const posts = {
  has: (slotKey: string) => !!db.prepare("SELECT 1 FROM posts WHERE slot_key = ?").get(slotKey),
  /** When the bot first ran; slots due before this are never back-filled. */
  startedAt: (now: number) => {
    db.prepare("INSERT OR IGNORE INTO posts (slot_key, kind, status, due_at) VALUES ('start', 'start', 'start', ?)").run(now);
    return (db.prepare("SELECT due_at FROM posts WHERE slot_key = 'start'").get() as { due_at: number }).due_at;
  },
  lastPostedAt: () =>
    (db.prepare("SELECT MAX(posted_at) AS t FROM posts").get() as { t: number | null }).t ?? 0,
  posted: (p: { slotKey: string; kind: string; dueAt: number; postId: string; at: number; questionJson?: string }) =>
    db
      .prepare(
        "INSERT INTO posts (slot_key, kind, status, due_at, post_id, posted_at, question_json) VALUES (?, ?, 'posted', ?, ?, ?, ?)",
      )
      .run(p.slotKey, p.kind, p.dueAt, p.postId, p.at, p.questionJson ?? null),
  skipped: (slotKey: string, kind: string, dueAt: number) =>
    db
      .prepare("INSERT OR IGNORE INTO posts (slot_key, kind, status, due_at) VALUES (?, ?, 'skipped', ?)")
      .run(slotKey, kind, dueAt),
  /** Questions already posted, oldest first. */
  usedQuestions: () =>
    (
      db.prepare("SELECT question_json FROM posts WHERE question_json IS NOT NULL ORDER BY posted_at").all() as {
        question_json: string;
      }[]
    ).map((r) => JSON.parse(r.question_json) as { question: string; subject?: string }),
  dueForReveal: (before: number) =>
    db
      .prepare("SELECT * FROM posts WHERE kind = 'question' AND status = 'posted' AND revealed = 0 AND posted_at <= ?")
      .all(before) as PostRow[],
  /** The question posted in a Dhaka date's question slot (the latest, if there were several). */
  questionOn: (date: string) =>
    (
      db
        .prepare(
          "SELECT question_json FROM posts WHERE slot_key LIKE ? AND kind = 'question' AND status = 'posted' ORDER BY posted_at DESC LIMIT 1",
        )
        .get(`${date}|question|%`) as { question_json: string } | undefined
    )?.question_json,
  questionByPostId: (postId: string) =>
    db.prepare("SELECT * FROM posts WHERE post_id = ? AND kind = 'question'").get(postId) as PostRow | undefined,
  markRevealed: (postId: string) => db.prepare("UPDATE posts SET revealed = 1 WHERE post_id = ?").run(postId),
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
      .prepare("SELECT * FROM comments WHERE status IN ('pending','flagged','error') ORDER BY created_at")
      .all() as CommentRow[],
};

export interface PostRow {
  slot_key: string;
  post_id: string;
  question_json: string;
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
