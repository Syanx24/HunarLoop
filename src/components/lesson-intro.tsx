import type { Skill } from "@/lib/profile";
import { SkillArt, skillById } from "./skills";
import { useLocale } from "./locale";

export function LessonIntro({
  skill,
  title,
  prompt,
  topic,
}: {
  skill: Skill;
  title: string;
  prompt: string;
  topic?: string;
}) {
  const { locale } = useLocale();
  return (
    <div className={"lesson-intro tone-" + skill}>
      <span className="lesson-topic">{topic ?? skillById(skill, locale)?.name}</span>
      <h1>{title}</h1>
      <p>{prompt}</p>
      <SkillArt skill={skill} />
    </div>
  );
}
