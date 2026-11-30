import * as readline from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { comments } from "./db.js";
import { fb } from "./facebook.js";

const rl = readline.createInterface({ input: stdin, output: stdout });
const queue = comments.pending();

if (queue.length === 0) {
  console.log("Nothing to review.");
  process.exit(0);
}

console.log(`${queue.length} comment(s) waiting.\n[y] post draft  [e] edit then post  [n] reject  [s] skip for now  [q] quit\n`);

for (const c of queue) {
  console.log("─".repeat(60));
  console.log(`${c.status === "flagged" ? "⚠ FLAGGED" : c.status === "error" ? "✗ FAILED" : "Draft"}  ·  ${c.author}`);
  console.log(`Comment: ${c.message}`);
  if (c.reason) console.log(`Why:     ${c.reason}`);
  console.log(`Reply:   ${c.draft ?? "(no draft — write one with [e])"}`);

  const choice = (await rl.question("> ")).trim().toLowerCase();
  if (choice === "q") break;
  if (choice === "s" || choice === "") continue;
  if (choice === "n") {
    comments.update(c.comment_id, "rejected");
    continue;
  }

  let text = c.draft ?? "";
  if (choice === "e") text = (await rl.question("Your reply: ")).trim();
  if (choice !== "y" && choice !== "e") continue;
  if (!text) {
    console.log("Empty reply, skipped.");
    continue;
  }

  try {
    await fb.reply(c.comment_id, text);
    comments.update(c.comment_id, "replied", text);
    console.log("✓ Posted");
  } catch (err) {
    console.log("✗", err instanceof Error ? err.message : err);
  }
}

rl.close();
