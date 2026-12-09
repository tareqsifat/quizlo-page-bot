import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright-core";
import { config } from "./config.js";
import type { Question } from "./quiz.js";
import { dhakaDate } from "./time.js";

/**
 * Question card: the question printed on a sheet of blank paper held up against a landscape.
 * The look follows the reference card in templates/images/reference.jpg (Noto Sans Bengali, black
 * ink, left-aligned, question / options / source). The photos in templates/images/paper-*.jpg
 * rotate by day, so consecutive days never look the same.
 */

export type CardSize = "card" | "story";

const LABELS = ["ক", "খ", "গ", "ঘ", "ঙ"];
const PHOTO = { w: 896, h: 1120 };

/** Where the white sheet is inside each photo (pixels of the 896x1120 file). */
const PAPER: Record<string, { x: number; y: number; w: number; h: number }> = {
  "paper-1.jpg": { x: 133, y: 126, w: 635, h: 884 },
  "paper-2.jpg": { x: 133, y: 126, w: 632, h: 884 },
  "paper-3.jpg": { x: 112, y: 129, w: 677, h: 893 },
};

/** Photos in templates/images, in a fixed order. Add a paper-N.jpg and its PAPER entry to add one. */
export function paperPhotos(dir = resolve(config.templatesDir, "images")): string[] {
  return readdirSync(dir).filter((f) => f in PAPER).sort();
}

/** The photo for a Dhaka date: one after another, the next day always a different one. */
export function photoFor(date: string, photos = paperPhotos()): string {
  const day = Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000);
  return photos[day % photos.length];
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const dataUri = (file: string, mime: string) => `data:${mime};base64,${readFileSync(file).toString("base64")}`;

/**
 * Options go in a 2x2 grid (ক খ / গ ঘ) when the widest one fits in half the text width, otherwise
 * stacked one per line. `widths` are the options' natural one-line widths, `avail` the text width.
 */
export function chooseLayout(widths: number[], avail: number, gap: number): "grid" | "list" {
  if (widths.length !== 4) return "list";
  return Math.max(...widths) <= (avail - gap) / 2 ? "grid" : "list";
}

export function cardHtml(q: Question, photo: string, size: CardSize): string {
  const paper = PAPER[photo];
  const img = dataUri(resolve(config.templatesDir, "images", photo), "image/jpeg");
  const font = (w: number) => dataUri(resolve("fonts", `noto-sans-bengali-bengali-${w}-normal.woff2`), "font/woff2");
  const options = q.options
    .map((o, i) => `<div class="opt"><span>${LABELS[i]}.</span> ${esc(o)}</div>`)
    .join("");
  const story = size === "story";
  const scale = 1.3; // Story: photo 1.3x, sides trimmed, photo sits at the bottom, stretched sky fills above
  const left = Math.round((1080 - PHOTO.w * scale) / 2);
  const top = Math.round(1920 - PHOTO.h * scale);
  return `<!doctype html><html lang="bn"><head><meta charset="utf-8"><style>
@font-face{font-family:N;font-weight:500;src:url(${font(500)})}
@font-face{font-family:N;font-weight:600;src:url(${font(600)})}
*{box-sizing:border-box;margin:0}
html,body{width:${story ? 1080 : PHOTO.w}px;height:${story ? 1920 : PHOTO.h}px;overflow:hidden;background:#fff}
${story ? `.band{position:absolute;left:-60px;width:1200px;height:${top}px;background-image:url(${img});background-repeat:no-repeat}
.top{top:0;background-position:${left + 60}px 0;background-size:${Math.round(PHOTO.w * scale)}px 30000px;filter:blur(12px);top:-20px;height:${top + 420}px}` : ""}
.photo{position:absolute;left:${story ? left : 0}px;top:${story ? top : 0}px;width:${PHOTO.w}px;height:${PHOTO.h}px;
  background:url(${img}) 0 0/100% 100%;${story ? `transform:scale(${scale});transform-origin:0 0;-webkit-mask-image:linear-gradient(transparent 0,#000 16%);` : ""}}
.paper{position:absolute;left:${paper.x}px;top:${paper.y}px;width:${paper.w}px;height:${paper.h}px;
  padding:0 ${Math.round(paper.w * 0.012)}px 0 ${Math.round(paper.w * 0.105)}px;padding-top:${Math.round(paper.h * 0.035)}px;display:flex;flex-direction:column;justify-content:center;
  font-family:N,"Noto Sans Bengali",sans-serif;color:#1d1d1d;letter-spacing:0;mix-blend-mode:multiply;text-wrap:pretty}
.paper>div{filter:blur(.3px)}
.grain{position:absolute;inset:0;mix-blend-mode:multiply;opacity:.16;pointer-events:none}
.q{font-weight:600;font-size:var(--fs,42px);line-height:1.38}
.opts.grid{display:grid;grid-template-columns:1fr 1fr;column-gap:var(--gap,40px)}
.opt{white-space:normal}
.opts:not(.grid) .opt + .opt{margin-top:calc(var(--fs,42px) * .32)}
.opts.measure .opt{display:inline-block;white-space:nowrap}
.opts{margin-top:calc(var(--fs,42px) * .75)}
.opt{font-weight:600;font-size:calc(var(--fs,42px) * .88);line-height:1.4}
.src{margin-top:calc(var(--fs,42px) * .95);font-weight:500;font-size:calc(var(--fs,42px) * .68);line-height:1.4}
</style></head><body>${story ? '<div class="band top"></div>' : ""}
<div class="photo"><div class="paper" id="p">
<div class="q">${esc(q.question)}</div><div class="opts">${options}</div>${q.source ? `<div class="src">${esc(q.source)}</div>` : ""}
</div>
<svg class="grain" style="left:${paper.x}px;top:${paper.y}px;width:${paper.w}px;height:${paper.h}px;position:absolute" xmlns="http://www.w3.org/2000/svg"><filter id="g"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="4"/><feColorMatrix type="saturate" values="0"/></filter><rect width="100%" height="100%" filter="url(#g)"/></svg></div></body></html>`;
}

/** Renders the card (896x1120 photo, 2x) or the Story (1080x1920) as a PNG. The answer is not shown. */
export async function renderCard(q: Question, size: CardSize = "card", date = dhakaDate(Date.now() / 1000)): Promise<Buffer> {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: process.getuid?.() === 0 ? ["--no-sandbox"] : [],
  });
  try {
    const story = size === "story";
    const page = await browser.newPage({
      viewport: story ? { width: 1080, height: 1920 } : { width: PHOTO.w, height: PHOTO.h },
      deviceScaleFactor: story ? 1 : 2,
    });
    await page.setContent(cardHtml(q, photoFor(date), size), { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);
    // Measure every option on one line, then decide between a 2x2 grid and a list.
    const m = await page.evaluate(() => {
      const opts = document.querySelector(".opts")!;
      opts.classList.add("measure");
      const widths = [...opts.children].map((o) => (o as HTMLElement).getBoundingClientRect().width);
      opts.classList.remove("measure");
      const p = document.getElementById("p")!;
      const cs = getComputedStyle(p);
      return { widths, avail: p.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) };
    });
    const layout = config.cardOptions === "auto" ? chooseLayout(m.widths, m.avail, 40) : config.cardOptions;
    await page.evaluate(async (grid) => {
      if (grid) document.querySelector(".opts")!.classList.add("grid");
      // Long questions: shrink the type until everything fits inside the paper.
      const p = document.getElementById("p")!;
      let fs = 42;
      while (p.scrollHeight > p.clientHeight + 1 && fs > 24) p.style.setProperty("--fs", `${--fs}px`);
    }, layout === "grid");
    return await page.screenshot({ type: "png" });
  } finally {
    await browser.close();
  }
}
