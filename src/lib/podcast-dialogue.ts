import type { Skill, SpokenLanguage } from "./profile";
import { coreEpisode } from "./core-episodes";
import { salesEpisode } from "./sales-episodes";
import { northEpisodes } from "./podcast-north";
import { southEpisodes } from "./podcast-south";

const translated = { ...northEpisodes, ...southEpisodes };

// Narration and the readable transcript always use the same authored script.
export function dialogueFor(
  skill: Skill,
  lesson: number,
  spoken: SpokenLanguage,
): readonly string[] {
  if (skill === "sales") return salesEpisode(spoken, lesson);
  if (spoken === "en") return coreEpisode(skill, lesson);
  return translated[spoken][skill][lesson];
}
