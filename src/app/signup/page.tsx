import { Onboarding } from "@/components/onboarding";
import { skillById } from "@/components/skills";

export const metadata = { title: "Sign up · HunarLoop" };
export default async function Signup({
  searchParams,
}: {
  searchParams: Promise<{ skill?: string }>;
}) {
  const { skill } = await searchParams;
  return <Onboarding preferred={skillById(skill)?.id} />;
}
