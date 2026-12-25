import { LearningPath } from "@/components/learning-path";
import { skillById } from "@/components/skills";

export const metadata = { title: "My path · HunarLoop" };
export default async function Learn({
  searchParams,
}: {
  searchParams: Promise<{ skill?: string }>;
}) {
  const { skill } = await searchParams;
  return <LearningPath preferred={skillById(skill)?.id} />;
}
