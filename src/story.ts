import { renderCard } from "./card.js";
import type { Question } from "./quiz.js";

/** Renders the question as a 1080x1920 Story image. The answer is not shown. */
export const renderStoryImage = (q: Question, date?: string) => renderCard(q, "story", date);
