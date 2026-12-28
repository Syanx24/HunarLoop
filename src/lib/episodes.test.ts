import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { skills } from "../components/skills";
import { allowedLanguages, lessonCount } from "./profile";
import { coreEpisode } from "./core-episodes";
import { salesEpisode } from "./sales-episodes";
import { salesLesson } from "./sales";
import cues from "./episode-cues.json";

test("all lessons have four podcast turns and bundled recordings match their scripts", () => {
  const tracks = new Set<string>();
  for (const course of skills) {
    expect(course.lessons.length).toBe(lessonCount);
    expect(course.milestones.length * 2).toBe(lessonCount);
    const locales = course.id === "sales" ? allowedLanguages.sales : ["en"];
    for (const language of locales) {
      for (let i = 0; i < lessonCount; i++) {
        const key =
          (course.id === "sales" ? "sales-" + language : course.id) + "-" + i;
        const lines =
          course.id === "sales"
            ? salesEpisode(language, i)
            : coreEpisode(course.id, i);
        const data = cues[key as keyof typeof cues];
        expect(lines).toHaveLength(4);
        expect(lines.every((text) => text.trim().length > 0)).toBe(true);
        if (course.id === "sales") {
          const lesson = salesLesson(language, i);
          expect(lesson.replies[lesson.answer][0].length).toBeGreaterThan(0);
          if (language === "en")
            expect(lesson.title).toBe(course.lessons[i][0]);
        }
        // These languages use on-demand Bulbul audio and have no bundled MP3.
        if (language === "pa" || language === "od") {
          expect(data).toBeUndefined();
          continue;
        }
        expect(data, key).toBeDefined();
        expect(data.hash, key).toEqual(
          createHash("sha256")
            .update(JSON.stringify(lines))
            .digest("hex")
            .slice(0, 12),
        );
        expect(data.cues).toHaveLength(lines.length);
        expect(data.cues[0]).toBe(0);
        const boundaries = [...data.cues, data.duration];
        expect(data.cues.every((t, j) => t < boundaries[j + 1])).toBe(true);
        const file = readFileSync(
          join(process.cwd(), "public", "episodes", key + ".mp3"),
        );
        expect(file.toString("ascii", 0, 3)).toBe("ID3");
        // The offline narration is mono MP3 encoded at 48 kb/s.
        expect(Math.abs(file.length / 6000 - data.duration), key).toBeLessThan(
          1,
        );
        tracks.add(key);
      }
    }
  }
  expect(tracks.size).toBe(Object.keys(cues).length);
});
