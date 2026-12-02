import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { config } from "./config.js";
import type { Question } from "./quiz.js";

const run = promisify(execFile);

/** Renders the question as a 1080x1920 Story image with quizlo-image-gen. The answer is not shown. */
export async function renderStoryImage(q: Question): Promise<Buffer> {
  const dir = mkdtempSync(join(tmpdir(), "quizlo-story-"));
  try {
    const input = join(dir, "q.json");
    writeFileSync(input, JSON.stringify([{ ...q, id: 1 }]));
    const cwd = resolve(config.imageGenDir);
    await run("node", ["src/cli.js", "card", "--input", input, "--size", "story", "--out", dir], { cwd, timeout: 120_000 });
    const png = readdirSync(dir).find((f) => f.endsWith(".png"));
    if (!png) throw new Error("quizlo-image-gen wrote no image");
    return readFileSync(join(dir, png));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
