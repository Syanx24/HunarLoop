import { expect, it, vi } from "vitest";
import { lessonCount, spokenLanguages } from "@/lib/profile";
import { podcastTurns } from "./podcast";

vi.mock("server-only", () => ({}));

it("provides a distinct localised four-turn conversation for each lesson and language", () => {
  const scripts = new Set<string>();
  const pairs = new Set<string>();
  for (const spoken of spokenLanguages) {
    const pair = podcastTurns("dsa", 0, spoken)
      .slice(0, 2)
      .map((t) => t.speaker);
    expect(pair[0]).not.toBe(pair[1]);
    const tag = spoken === "hinglish" ? "enhi" : spoken === "od" ? "or" : spoken;
    for (const speaker of pair) expect(speaker).toContain("_" + tag + "_");
    pairs.add(pair.join(","));
    for (const skill of ["dsa", "aiml", "communication", "sales"] as const) {
      for (let lesson = 0; lesson < lessonCount; lesson++) {
        const turns = podcastTurns(skill, lesson, spoken);
        expect(turns).toHaveLength(4);
        expect(turns.map((t) => t.speaker)).toEqual([...pair, ...pair]);
        for (const t of turns) {
          expect(t.language_code).toBe(
            (spoken === "hinglish" ? "hi" : spoken) + "-IN",
          );
          expect(t.text.trim().length).toBeGreaterThan(0);
          expect(t.text.length).toBeLessThanOrEqual(500);
        }
        const script = turns.map((t) => t.text).join(" ");
        const alphabet = {
          en: /[a-z]/i,
          hi: /\p{Script=Devanagari}/u,
          hinglish: /\p{Script=Devanagari}/u,
          mr: /\p{Script=Devanagari}/u,
          gu: /\p{Script=Gujarati}/u,
          bn: /\p{Script=Bengali}/u,
          ta: /\p{Script=Tamil}/u,
          te: /\p{Script=Telugu}/u,
          kn: /\p{Script=Kannada}/u,
          ml: /\p{Script=Malayalam}/u,
          pa: /\p{Script=Gurmukhi}/u,
          od: /\p{Script=Oriya}/u,
        };
        expect(script).toMatch(alphabet[spoken]);
        if (skill !== "communication" || spoken === "en") {
          for (const turn of turns) expect(turn.text).toMatch(alphabet[spoken]);
        }
        if (spoken === "hinglish") expect(script).toMatch(/[a-z]/i);
        scripts.add(script);
      }
    }
  }
  expect(scripts.size).toBe(4 * lessonCount * spokenLanguages.length);
  expect(pairs.size).toBe(spokenLanguages.length);
});
