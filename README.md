# Quizlo Page Bot

> **Moved to the server.** Posting (question, quiz schedule, wrap-up, answer comments) now runs inside
> `quizlo_backend` and is managed from the admin panel under *Social Media*; see `quizlo_infra/SOCIAL_MEDIA.md`.
> Do not run this bot's posting and the backend's at the same time: the page gets every post twice.
> The daily Story image and Claude comment replies are not ported and still live only here.

Runs Quizlo's Facebook **Page** (not the group):

- **Up to three posts a day** (Dhaka time): a question from your bank (12:30), the daily quiz schedule (17:00) and participant counts (22:45). A reminder post is available but off
- **Post wording** lives in [`templates/`](templates/README.md); edit it without touching code
- **Answer reveal** as a comment N hours after each question
- Missed posts are published if still useful. See `GUIDE.md`
- **Comment replies** written by Claude in the commenter's language (Bangla / Banglish / English)
  - `approve` mode (default): Claude drafts, you approve in the terminal with `npm run review`
  - `auto` mode: Claude replies directly
  - Complaints, payments, bugs, exam dates/results and anything sensitive are **flagged for you**, never auto-answered
- Quiz answers are never leaked in replies before the reveal

It polls the Graph API every few minutes, so you don't need a public URL, webhooks or Meta app review.
Claude runs through the Agent SDK on your **Claude Pro plan** ($20/month of Agent SDK credit). No API key.

---

## Setup (about 30 minutes, one time)

### 1. Install
```bash
npm install
cp .env.example .env
cp data/questions.sample.json data/questions.json   # then replace with real questions
```

### 2. Log in to Claude (once per machine)
```bash
npm i -g @anthropic-ai/claude-code
claude          # then type /login and sign in with your Pro account
```
Make sure `ANTHROPIC_API_KEY` is **not** set in your shell or `.env`, or usage gets billed to the API instead of your plan.

### 3. Get a Facebook Page token
1. Go to <https://developers.facebook.com/apps> → **Create app** → use case *Manage everything on your Page* (or type *Business*). Leave it in **Development** mode; you're an admin of the app and the Page, which is all this needs.
2. Open **Graph API Explorer** (Tools menu). Select your app. Under *User or Page*, choose **Get User Access Token** and tick:
   `pages_show_list`, `pages_read_engagement`, `pages_read_user_content`, `pages_manage_posts`, `pages_manage_engagement`
3. Click **Generate Access Token** and allow your Quizlo Page.
4. Paste that token into the **Access Token Debugger** (Tools menu) → **Extend Access Token**. Copy the long-lived user token.
5. Back in Graph API Explorer, with the long-lived token, run `GET me/accounts`. Find Quizlo in the list and copy its `id` → `FB_PAGE_ID` and its `access_token` → `FB_PAGE_TOKEN`.
   A Page token from a long-lived user token does not expire (unless you change your password or remove the app).

### 4. Check everything
```bash
npm run check
```
Should print ✓ for token, questions and post access.

### 5. Try one post, then run
```bash
npm run preview    # shows today's posts, publishes nothing
npm run post-now   # publishes a question immediately
npm start          # keeps running: timed posts, reveals, comment handling
```
In another terminal, whenever you have a minute:
```bash
npm run review
```

---

## Question file format
`data/questions.json` is an array. Export from Quizlo's MySQL in this shape (`answer` is the 0-based index):
```json
{ "question": "...", "options": ["...", "...", "...", "..."], "answer": 1,
  "explanation": "optional", "source": "optional, e.g. ৪৫তম বিসিএস প্রিলি" }
```

## Running it 24/7
It must stay running to post and reply. On a VPS (e.g. the planned DigitalOcean droplet):
```bash
npm i -g pm2
pm2 start "npm start" --name quizlo-page-bot
pm2 save && pm2 startup
```
Do step 2 (`claude` → `/login`) on the server too.

## Going from approve → auto
Run `approve` for about a week. If you're posting most drafts unedited, set `REPLY_MODE=auto` in `.env` and restart. Flagged comments still wait for you in `npm run review`.

## Cost
Each comment is one short Haiku call. A few hundred comments a month should sit well inside the $20 Agent SDK credit. Check usage in your Claude settings after the first week.

## Not included (on purpose)
- **Facebook Group**: Meta removed the Groups API in 2024. Use the group's own tools: membership questions + *Admin Assist* rules for join requests, and the built-in post scheduler.
- **Ads**: run them yourself in Ads Manager for now.

## Files
| File | What it does |
|---|---|
| `src/run.ts` | Main loop, `--check`, `--post-now` |
| `src/preview.ts` | Prints today's posts without publishing |
| `src/schedule.ts` | Time slots and daily quiz post wording |
| `src/dailyQuiz.ts` | Reads quizzes from the public API |
| `src/jobs.ts` | Publishing, reveals, comment polling |
| `src/claude.ts` | Reply prompt + decision parsing (edit the tone rules here) |
| `src/facebook.ts` | Graph API calls |
| `src/review.ts` | Terminal approval queue |
| `src/quiz.ts` | Question loading and question post wording |
| `src/time.ts` | Dhaka time and Bangla digits |
| `src/db.ts` | SQLite state in `data/bot.sqlite` |
