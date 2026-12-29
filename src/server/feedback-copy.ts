import "server-only";
import type { FeedbackTranslation } from "@/lib/feedback";
import type { SpokenLanguage } from "@/lib/profile";
import { communication } from "./communication-questions";
import { communicationSuggestions } from "./communication-suggestions";
import type { FeedbackDetails } from "./feedback-ticket";
import { interviewQuestions } from "./interview-cases";
import { gapWording, salesFollowUp } from "./roleplay-grading";
import { roleScene } from "./roleplay-scenes";
import { refundCopy } from "./sarvam";

// Reconstruct the questions that were asked, including retries and alternate
// interview cases. Personal conversation and evidence are never submitted
// for translation. Show original restores the exact dialogue.
export function reportCopy(
  language: SpokenLanguage, translated: string, details?: FeedbackDetails, customReply = false,
): FeedbackTranslation {
  if (!details) return { text: translated };
  if (details.kind === "refund") {
    const copy = refundCopy(language, details.verdict);
    return customReply ? { text: copy.feedback, reply: translated } : { text: translated, reply: copy.reply };
  }
  const { skill } = details;
  if (details.kind === "interview") {
    const { alternate, track } = details;
    const questions = skill === "communication" && language !== "en"
      ? communication[language].interviews[Number(alternate)]
      : interviewQuestions({ skill, language, interview: track }, alternate);
    return { text: translated, questions };
  }

  const { lesson, retries } = details;
  const scene = roleScene({ skill: details.skill, language, lesson });
  const suggestions = skill === "communication" && language !== "en"
    ? communicationSuggestions[language][lesson] : undefined;
  const gap = gapWording(scene, details, suggestions);
  let questions: string[];
  if (scene.sales) {
    const first = details.reversed ? 1 : 0;
    questions = [
      scene.stages[0].prompt, salesFollowUp(scene, 1, first, retries[0]), salesFollowUp(scene, 2, 1 - first, retries[1]),
    ];
  } else if (language !== "en") {
    const row = communication[language].lessons[lesson];
    questions = [row[0], row[retries[0] ? 2 : 1], row[retries[1] ? 4 : 3]];
  } else {
    questions = scene.stages.map((stage, i) => retries[i - 1] ? stage.retry : stage.prompt);
  }
  return { text: details.hasCoaching ? translated : gap.next, gap, questions };
}
