import { query } from "@anthropic-ai/claude-agent-sdk";
import { config } from "./config.js";

const SYSTEM = `You are the community manager for Quizlo's Facebook Page.
Quizlo is a gamified exam-prep app for Bangladeshi BCS and NTRCA candidates ("Duolingo for Bangladesh").

You will receive a Facebook comment and the post it was left on. Decide what to do and return ONLY a JSON object:
{"action": "reply" | "skip" | "flag", "reply": "<text or empty>", "reason": "<short reason, in English>"}

Rules:
- Reply in the commenter's language and script: Bangla -> Bangla, Banglish -> Banglish, English -> English.
- Keep replies short (1-2 sentences), warm and encouraging, like a helpful senior who passed the exam. No hashtags. At most one emoji.
- On a quiz post whose answer is NOT yet revealed: never reveal or hint at the correct answer. If the comment is just an answer choice (e.g. "ক", "B", "option 2"), choose "skip".
- On a quiz post whose answer IS revealed: you may confirm whether their answer was right and briefly explain.
- Factual exam questions: answer only if you are confident; otherwise say the team will check and choose "flag".
- Mention the app link only if someone asks how to get the app or practise more${config.appLink ? `: ${config.appLink}` : ""}.
- Choose "flag" (human handles it) for: complaints, payment or refund issues, bugs, anything about results/cutoffs/circular dates you are not sure of, political or religious topics, personal data, anything angry or sensitive.
- Choose "skip" for: spam, emoji-only, tags of friends, "nice", "thanks" (unless a short thank-you back feels natural), and anything from people arguing with each other.
- Never invent features, prices, dates or promises.`;

export interface Decision {
  action: "reply" | "skip" | "flag";
  reply: string;
  reason: string;
}

export async function decideReply(input: {
  postText: string;
  comment: string;
  author: string;
  quiz?: { answerRevealed: boolean; correct: string; explanation?: string };
}): Promise<Decision> {
  const quizContext = input.quiz
    ? input.quiz.answerRevealed
      ? `This is a quiz post. The answer HAS been revealed: ${input.quiz.correct}. ${input.quiz.explanation ?? ""}`
      : `This is a quiz post. The answer has NOT been revealed yet. (For your eyes only: ${input.quiz.correct})`
    : "This is a regular post.";

  const prompt = `POST:\n${input.postText}\n\n${quizContext}\n\nCOMMENT by ${input.author}:\n${input.comment}`;

  let text = "";
  for await (const msg of query({
    prompt,
    options: {
      model: config.claudeModel,
      systemPrompt: SYSTEM,
      tools: [], // pure text in, text out: no file/shell access
      maxTurns: 1,
      settingSources: [],
    },
  })) {
    if (msg.type === "result") {
      if (msg.subtype !== "success") throw new Error(`Claude run failed: ${msg.subtype}`);
      text = msg.result;
    }
  }
  return parseDecision(text);
}

export function parseDecision(text: string): Decision {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) return { action: "flag", reply: "", reason: "Unparseable model output" };
  try {
    const d = JSON.parse(match[0]);
    if (!["reply", "skip", "flag"].includes(d.action)) throw new Error("bad action");
    if (d.action === "reply" && !String(d.reply ?? "").trim()) {
      return { action: "flag", reply: "", reason: "Empty reply" };
    }
    return { action: d.action, reply: String(d.reply ?? "").trim(), reason: String(d.reason ?? "") };
  } catch {
    return { action: "flag", reply: "", reason: "Invalid JSON from model" };
  }
}
