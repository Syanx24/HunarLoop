import { expect, it, vi } from "vitest";
import { spokenLanguages, type SpokenLanguage } from "@/lib/profile";
import { directCalls } from "@/lib/roleplay";
import { localMark, nextPrompt } from "./roleplay-grading";
import { roleScene } from "./roleplay-scenes";

vi.mock("server-only", () => ({}));

const questions: Record<SpokenLanguage, [string, string]> = {
  en: ["What's your monthly budget?", "How many orders arrive each month?"],
  hinglish: ["Kitna kharch kar sakte hain?", "Monthly kitne orders milte hain?"],
  bn: ["আপনার মাসিক বাজেট কত?", "মাসে কত অর্ডার পান?"],
  hi: ["आप कितना खर्च कर सकती हैं?", "महीने में कितने ऑर्डर आते हैं?"],
  ta: ["உங்கள் மாத பட்ஜெட் என்ன?", "மாதத்துக்கு எத்தனை ஆர்டர்கள் கிடைக்கும்?"],
  te: ["మీ నెలవారీ బడ్జెట్ ఎంత?", "నెలకు ఎన్ని ఆర్డర్లు అందుతాయి?"],
  mr: ["तुमचं मासिक बजेट किती आहे?", "दर महिन्याला किती ऑर्डर येतात?"],
  gu: ["તમારું માસિક બજેટ કેટલું છે?", "મહિને કેટલા ઓર્ડર આવે છે?"],
  kn: ["ನಿಮ್ಮ ತಿಂಗಳ ಬಜೆಟ್ ಎಷ್ಟು?", "ತಿಂಗಳಿಗೆ ಎಷ್ಟು ಆರ್ಡರ್ ಬರುತ್ತವೆ?"],
  ml: ["നിങ്ങളുടെ പ്രതിമാസ ബജറ്റ് എത്രയാണ്?", "മാസത്തിൽ എത്ര ഓർഡറുകൾ ലഭിക്കും?"],
};

it.each(spokenLanguages)("answers the two Sales discovery questions in either order in %s", language => {
  const scene = roleScene(directCalls(language).sales);
  const [budget, volume] = questions[language];
  for (const first of [0, 1]) {
    const prompts = [volume, budget];
    const a = localMark(scene, [], prompts[first]);
    const b = localMark(scene, [a], prompts[1 - first]);
    expect(a.stage).toBe(first);
    expect(nextPrompt(scene, [a])).toContain(scene.sales!.questions[first][1]);
    expect(nextPrompt(scene, [a, b])).toContain(scene.sales!.questions[1 - first][1]);
  }
});
