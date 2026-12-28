import type { SpokenLanguage } from "./profile";

type LanguageMapCopy = {
  title: readonly [prefix: string, highlighted: string, suffix: string];
  line: string;
  // English and Hinglish appear as language controls between these fragments.
  coverage: readonly [prefix: string, between: string, suffix: string];
};

export const languageMapCopy = {
  en: {
    title: ["Learn in ", "your language.", ""],
    line: "Listen. Practice. Build confidence.",
    coverage: ["10 regional languages, plus ", " and ", "."],
  },
  hinglish: {
    title: ["", "Apni bhasha", " mein seekhein."],
    line: "Sunein. Practice karein. Confidence badhayein.",
    coverage: ["10 regional languages ke saath ", " aur ", " bhi."],
  },
  bn: {
    title: ["", "নিজের ভাষায়", " শিখুন।"],
    line: "শুনুন। অনুশীলন করুন। আত্মবিশ্বাস বাড়ান।",
    coverage: ["১০টি আঞ্চলিক ভাষার পাশাপাশি ", " ও ", "।"],
  },
  ta: {
    title: ["", "உங்கள் மொழியில்", " கற்றுக்கொள்ளுங்கள்."],
    line: "கேளுங்கள். பயிற்சி செய்யுங்கள். தன்னம்பிக்கை பெறுங்கள்.",
    coverage: ["10 வட்டார மொழிகளுடன் ", " மற்றும் ", "."],
  },
  te: {
    title: ["", "మీ భాషలో", " నేర్చుకోండి."],
    line: "వినండి. సాధన చేయండి. ఆత్మవిశ్వాసం పెంచుకోండి.",
    coverage: ["10 ప్రాంతీయ భాషలతో పాటు ", ", ", " కూడా."],
  },
  mr: {
    title: ["", "आपल्या भाषेत", " शिका."],
    line: "ऐका. सराव करा. आत्मविश्वास वाढवा.",
    coverage: ["१० प्रादेशिक भाषांसोबत ", " आणि ", " देखील."],
  },
  hi: {
    title: ["", "अपनी भाषा", " में सीखें।"],
    line: "सुनें। अभ्यास करें। आत्मविश्वास बढ़ाएँ।",
    coverage: ["10 क्षेत्रीय भाषाओं के साथ ", " और ", " भी।"],
  },
  gu: {
    title: ["", "તમારી ભાષામાં", " શીખો."],
    line: "સાંભળો. અભ્યાસ કરો. આત્મવિશ્વાસ વધારો.",
    coverage: ["૧૦ પ્રાદેશિક ભાષાઓ સાથે ", " અને ", " પણ."],
  },
  kn: {
    title: ["", "ನಿಮ್ಮ ಭಾಷೆಯಲ್ಲಿ", " ಕಲಿಯಿರಿ."],
    line: "ಕೇಳಿ. ಅಭ್ಯಾಸ ಮಾಡಿ. ಆತ್ಮವಿಶ್ವಾಸ ಬೆಳೆಸಿಕೊಳ್ಳಿ.",
    coverage: ["10 ಪ್ರಾದೇಶಿಕ ಭಾಷೆಗಳ ಜೊತೆಗೆ ", " ಮತ್ತು ", " ಕೂಡ."],
  },
  ml: {
    title: ["", "നിങ്ങളുടെ ഭാഷയിൽ", " പഠിക്കാം."],
    line: "കേൾക്കാം. പരിശീലിക്കാം. ആത്മവിശ്വാസം വളർത്താം.",
    coverage: ["10 പ്രാദേശിക ഭാഷകൾക്ക് പുറമെ ", ", ", " എന്നിവയും."],
  },
  pa: {
    title: ["", "ਆਪਣੀ ਭਾਸ਼ਾ", " ਵਿੱਚ ਸਿੱਖੋ।"],
    line: "ਸੁਣੋ। ਅਭਿਆਸ ਕਰੋ। ਆਤਮ-ਵਿਸ਼ਵਾਸ ਵਧਾਓ।",
    coverage: ["10 ਖੇਤਰੀ ਭਾਸ਼ਾਵਾਂ ਦੇ ਨਾਲ ", " ਤੇ ", " ਵੀ।"],
  },
  od: {
    title: ["", "ନିଜ ଭାଷାରେ", " ଶିଖନ୍ତୁ।"],
    line: "ଶୁଣନ୍ତୁ। ଅଭ୍ୟାସ କରନ୍ତୁ। ଆତ୍ମବିଶ୍ୱାସ ବଢ଼ାନ୍ତୁ।",
    coverage: ["୧୦ଟି ଆଞ୍ଚଳିକ ଭାଷା ସହିତ ", " ଓ ", " ମଧ୍ୟ।"],
  },
} as const satisfies Record<SpokenLanguage, LanguageMapCopy>;
