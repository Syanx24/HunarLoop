import "server-only";
import type { Skill, SpokenLanguage } from "@/lib/profile";
import { dialogueFor } from "@/lib/podcast-dialogue";
import { voices } from "./voices";
import type { PodcastTurn } from "./sarvam";

export function podcastTurns(
  skill: Skill,
  lesson: number,
  spoken: SpokenLanguage,
): PodcastTurn[] {
  const lines = dialogueFor(skill, lesson, spoken);
  return lines.map((text, i) => ({
    model: "bulbul:v4-flash",
    text,
    speaker: voices[spoken][i % 2],
    language_code: (spoken === "hinglish" ? "hi" : spoken) + "-IN",
    speech_sample_rate: 24000,
    output_audio_codec: "wav",
    // A curious, slightly quicker question and a more measured explanation.
    pace: [1.01, 0.97, 1.03, 0.96][i],
    temperature: i % 2 === 0 ? 0.65 : 0.54,
  }));
}
