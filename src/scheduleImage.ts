import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { chromium } from "playwright";
import { bn } from "./time.js";

/** One quiz line on the picture. The text is exactly what the schedule post lists. */
export interface ScheduleRow {
  time: string; // "রাত ৮:৩০টা"
  subject: string;
  minutes: number;
}

export type ScheduleStyle = "navy" | "cream";

const W = 1080;
const H = 1350; // 4:5, the tallest feed shape Facebook shows uncropped

/** The two designs take turns, one per day, so the page never shows the same one twice in a row. */
export function scheduleStyle(date: string): ScheduleStyle {
  return Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000) % 2 === 0 ? "navy" : "cream";
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// Bundled with the app, so the picture looks the same on any server.
const requireFont = createRequire(import.meta.url);
const font = (weight: number) =>
  `@font-face { font-family: "Quizlo Bangla"; font-weight: ${weight}; src: url(data:font/woff2;base64,${readFileSync(
    requireFont.resolve(`@fontsource/noto-sans-bengali/files/noto-sans-bengali-bengali-${weight}-normal.woff2`),
  ).toString("base64")}) format("woff2") }`;

const FONTS = [500, 600, 700, 800].map(font).join("\n");

const CLOCK = `<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="#d9b45a" stroke-width="1.6"><circle cx="12" cy="12" r="9.5"/><path d="M12 6.5V12l3.5 2"/></svg>`;
const QUIZ = `<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="#d9b45a" stroke-width="1.6"><rect x="3.5" y="5" width="17" height="12" rx="2"/><path d="M9 20h6M12 17v3"/></svg>`;
const PAPER = `<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="#d9b45a" stroke-width="1.6"><path d="M6 3.5h9l3.5 3.5v13.5H6z"/><path d="M9 11h6M9 14.5h6"/></svg>`;
const ICONS = [CLOCK, QUIZ, CLOCK, QUIZ, PAPER];

const STAR = (fill: string) =>
  `<svg viewBox="0 0 40 40" width="100%" height="100%"><path d="M20 3l4.6 10.6L36 15l-8.6 7.6L30 34l-10-6-10 6 2.6-11.4L4 15l11.4-1.4z" fill="${fill}" stroke="#fffaf0" stroke-width="2.5" stroke-linejoin="round"/></svg>`;
const BOOK = `<svg viewBox="0 0 120 90" width="100%" height="100%"><path d="M4 14l50-8v70L4 84z" fill="#fffaf0" stroke="#8a9a8a" stroke-width="3"/><path d="M116 14L66 6v70l50 8z" fill="#fffaf0" stroke="#8a9a8a" stroke-width="3"/><path d="M14 28l32-5M14 40l32-5M14 52l32-5M74 23l32 5M74 35l32 5M74 47l32 5" stroke="#b9c3b4" stroke-width="2.5"/></svg>`;
const PEN = `<svg viewBox="0 0 40 150" width="100%" height="100%"><rect x="9" y="2" width="22" height="108" rx="9" fill="#e9b48a" stroke="#6c4b36" stroke-width="3"/><path d="M9 110h22l-11 36z" fill="#4a5560" stroke="#2c343c" stroke-width="3" stroke-linejoin="round"/><rect x="26" y="14" width="5" height="46" rx="2" fill="#6c7b88"/></svg>`;
const BRAIN = `<svg viewBox="0 0 120 100" width="100%" height="100%"><path d="M60 10c-14-9-34-2-36 16-12 3-18 17-10 28-6 14 4 28 19 26 6 10 22 12 27 2 5 10 21 8 27-2 15 2 25-12 19-26 8-11 2-25-10-28-2-18-22-25-36-16z" fill="#e9a9a0" stroke="#b86f69" stroke-width="3"/><path d="M60 14v78M38 36c8 2 12 8 10 16M82 36c-8 2-12 8-10 16M30 62c9-2 15 2 18 9M90 62c-9-2-15 2-18 9" fill="none" stroke="#b86f69" stroke-width="3" stroke-linecap="round"/></svg>`;
const GLOBE = `<svg viewBox="0 0 110 130" width="100%" height="100%"><circle cx="55" cy="52" r="46" fill="#bcd9e6" stroke="#5f8794" stroke-width="3.5"/><path d="M28 30c10-8 24-6 26 4-8 6-4 16-14 18-8-4-16-10-12-22zM62 58c10-4 22 2 20 14-4 8-14 14-20 6-4-8-4-14 0-20z" fill="#8bb08f" stroke="#5f8794" stroke-width="2"/><path d="M20 108h70M55 98v10" stroke="#5f8794" stroke-width="5" stroke-linecap="round"/></svg>`;

function navy(title: { count: string }, rows: ScheduleRow[]): string {
  const items = rows
    .map(
      (r, i) => `<div class="row">
        <span class="badge">${ICONS[i % ICONS.length]}</span>
        <span class="time">${esc(r.time)}</span><span class="dot">·</span><span class="sub">${esc(r.subject)}</span><span class="dot">·</span><span class="min">${bn(r.minutes)} মিনিট</span>
      </div>${i < rows.length - 1 ? '<div class="link"></div>' : ""}`,
    )
    .join("");
  return `<style>
  body { background: linear-gradient(165deg, #0b1633 0%, #0d1a3b 55%, #0a1330 100%); color: #fff }
  .frame { position: absolute; inset: 34px; border: 1.5px solid rgba(217,180,90,.5) }
  .frame:before, .frame:after { content: ""; position: absolute; width: 360px; height: 360px; border: 1.5px solid rgba(217,180,90,.22); transform: rotate(45deg) }
  .frame:before { left: -250px; top: -250px } .frame:after { right: -250px; bottom: -250px }
  .main { position: absolute; left: 100px; right: 100px; top: 90px; bottom: 90px; display: flex; flex-direction: column; justify-content: space-between; text-align: center }
  .t1 { font-size: 78px; font-weight: 800; line-height: 1.35; background: linear-gradient(180deg, #f0cf78, #c79a3b); -webkit-background-clip: text; color: transparent }
  .t2 { font-size: 118px; font-weight: 800; line-height: 1.25; margin-top: -4px }
  .rows { display: flex; flex-direction: column; align-items: stretch; margin: 26px 0 }
  .row { position: relative; border: 2px solid #c79a3b; border-radius: 30px; padding: 40px 36px 22px; font-size: 44px; font-weight: 700; line-height: 1.35; background: rgba(8,16,40,.55) }
  .badge { position: absolute; left: 50%; top: -17px; transform: translateX(-50%); background: #0c1836; padding: 0 12px; line-height: 0 }
  .link { width: 2px; height: 26px; background: #c79a3b; margin: 0 auto }
  .time, .min { white-space: nowrap } .time, .min, .dot { color: #e2bd62 } .dot { margin: 0 .35em; font-weight: 800 } .min { font-weight: 600 }
  .foot { border: 2px solid #c79a3b; border-radius: 22px; padding: 22px 30px; font-size: 40px; font-weight: 700; line-height: 1.4; background: rgba(199,154,59,.14) }
  .foot b { display: block; font-weight: 800; background: linear-gradient(180deg, #f0cf78, #c79a3b); -webkit-background-clip: text; color: transparent }
  </style>
  <div class="frame"></div>
  <div class="main" id="main">
    <div><div class="t1">আজ রাতে ${title.count}টি</div><div class="t2">বিসিএস কুইজ!</div></div>
    <div class="rows">${items}</div>
    <div class="foot">লিংকে গিয়ে রেজিস্টার করে অংশ নিন। <b>শুভকামনা!</b></div>
  </div>`;
}

function cream(title: { count: string }, rows: ScheduleRow[]): string {
  const seps = ["#b5655e", "#5b7f8f"];
  const items = rows
    .map(
      (r, i) => `<div class="row"><span class="time">${esc(r.time)}</span><span class="dot">·</span><span class="sub">${esc(r.subject)}</span><span class="dot">·</span><span class="min">${bn(r.minutes)} মিনিট</span></div>${
        i < rows.length - 1
          ? `<div class="sep" style="--c:${seps[i % 2]}"><i></i><u></u><b></b><u></u><i></i></div>`
          : ""
      }`,
    )
    .join("");
  const d = (css: string, svg: string) => `<div class="doodle" style="${css}">${svg}</div>`;
  return `<style>
  body { background: radial-gradient(circle at 50% 40%, #fdf6e0 0%, #f8edcc 100%); color: #14213d }
  .doodle { position: absolute }
  .main { position: absolute; left: 150px; right: 150px; top: 170px; bottom: 100px; display: flex; flex-direction: column; justify-content: space-between; text-align: center }
  .title { font-size: 60px; font-weight: 800; line-height: 1.4; color: #12204a; position: relative }
  .title:after { content: ""; display: block; height: 22px; margin: -2px auto 0; width: 92%; border-radius: 50%; background: rgba(214,170,110,.55); filter: blur(1px); transform: rotate(-.6deg) }
  .rows { display: flex; flex-direction: column; align-items: stretch; margin: 18px 0 }
  .row { font-size: 48px; font-weight: 700; line-height: 1.4; padding: 6px 0 }
  .time, .min { white-space: nowrap } .time { color: #8a2c22 } .sub { color: #101a3a } .min { color: #3f6f5e; font-weight: 600 } .dot { color: #8a9a9a; margin: 0 .3em }
  .sep { display: flex; align-items: center; justify-content: center; gap: 12px; margin: 10px auto; width: 56% }
  .sep u { flex: 1; height: 2px; background: var(--c); opacity: .8 } .sep i { width: 9px; height: 9px; border-radius: 50%; background: var(--c) }
  .sep b { width: 26px; height: 26px; border-radius: 50%; background: var(--c); box-shadow: 0 0 0 5px rgba(255,255,255,.55) }
  .foot { font-size: 42px; font-weight: 600; font-style: italic; line-height: 1.4; color: #12204a }
  </style>
  ${d("left:-30px;top:14px;width:70px;height:160px;transform:rotate(-14deg)", PEN)}
  ${d("left:70px;top:40px;width:40px;height:40px", STAR("#e9d2a4"))}
  ${d("right:-50px;top:-24px;width:200px;height:150px;transform:rotate(-8deg)", BOOK)}
  ${d("right:30px;top:150px;width:40px;height:40px", STAR("#e9d2a4"))} ${d("right:6px;top:196px;width:48px;height:48px", STAR("#e0c08a"))}
  ${d("left:-80px;top:360px;width:170px;height:130px;transform:rotate(-8deg)", BOOK)}
  ${d("right:-46px;top:400px;width:130px;height:104px", BRAIN)}
  ${d("left:22px;top:800px;width:34px;height:34px", STAR("#e9d2a4"))} ${d("left:46px;top:836px;width:48px;height:48px", STAR("#e0c08a"))}
  ${d("right:26px;top:800px;width:42px;height:42px", STAR("#e9d2a4"))} ${d("right:-6px;top:846px;width:48px;height:48px", STAR("#e0c08a"))}
  ${d("left:-50px;top:940px;width:130px;height:104px", BRAIN)}
  ${d("right:-30px;top:1000px;width:112px;height:132px", GLOBE)}
  <div class="main" id="main">
    <div class="title">আজ রাতে ${title.count}টি বিসিএস কুইজ!</div>
    <div class="rows">${items}</div>
    <div class="foot">লিংকে গিয়ে রেজিস্টার করে অংশ নিন। শুভকামনা!</div>
  </div>`;
}

export function scheduleHtml(rows: ScheduleRow[], style: ScheduleStyle): string {
  const title = { count: bn(rows.length) };
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  ${FONTS}
  * { box-sizing: border-box; margin: 0 }
  html, body { width: ${W}px; height: ${H}px; overflow: hidden }
  body { position: relative; font-family: "Quizlo Bangla", "Noto Sans Bengali", sans-serif }
  </style></head><body>${style === "navy" ? navy(title, rows) : cream(title, rows)}</body></html>`;
}

/** The schedule as a 1080x1350 PNG. Throws if the quizzes do not fit, rather than draw something cut off. */
export async function renderScheduleImage(rows: ScheduleRow[], style: ScheduleStyle): Promise<Buffer> {
  if (rows.length === 0) throw new Error("No quizzes to draw");
  const browser = await chromium.launch({
    args: ["--no-sandbox"],
    executablePath: process.env.CHROMIUM_PATH || undefined, // set only to use an already installed Chromium
  });
  try {
    const page = await browser.newPage({ viewport: { width: W, height: H } });
    await page.setContent(scheduleHtml(rows, style), { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);
    // Many or long lines: shrink everything inside until it fits the picture.
    const fits = await page.evaluate(() => {
      const main = document.getElementById("main")!;
      const rows = main.querySelectorAll<HTMLElement>(".rows, .row, .foot, .title, .t1, .t2");
      const base = new Map([...rows].map((e) => [e, parseFloat(getComputedStyle(e).fontSize)]));
      let scale = 1;
      while (main.scrollHeight > main.clientHeight + 1 && scale > 0.45) {
        scale -= 0.03;
        base.forEach((px, e) => (e.style.fontSize = `${px * scale}px`));
      }
      return main.scrollHeight <= main.clientHeight + 1;
    });
    if (!fits) throw new Error("The schedule does not fit on the picture");
    return Buffer.from(await page.screenshot({ type: "png" }));
  } finally {
    await browser.close();
  }
}
