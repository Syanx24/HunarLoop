import { notFound } from "next/navigation";
import { DirectVoice } from "@/components/direct-voice";

export const metadata = { title: "Live practice · HunarLoop" };

export default async function DirectPracticePage({
  params,
}: {
  params: Promise<{ skill: string }>;
}) {
  const { skill } = await params;
  if (skill !== "communication" && skill !== "sales") notFound();
  return <DirectVoice key={skill} skill={skill} />;
}
