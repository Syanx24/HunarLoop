import type { SpokenLanguage } from "./profile";

export const aboutText = {
  en: {
    nav: "About", title: "Meet the team", close: "Close", mascot: "Mascot",
    course: "Pursuing B.Tech in CSE", batch: "Graduating in 2027",
  },
  hinglish: {
    nav: "About", title: "Team se milein", close: "Band karein", mascot: "Mascot",
    course: "CSE mein B.Tech student", batch: "2027 batch",
  },
  hi: {
    nav: "परिचय", title: "टीम से मिलें", close: "बंद करें", mascot: "शुभंकर",
    course: "CSE में बीटेक की पढ़ाई", batch: "2027 बैच",
  },
  bn: {
    nav: "পরিচয়", title: "আমাদের দল", close: "বন্ধ করুন", mascot: "ম্যাসকট",
    course: "CSE-তে বি.টেক পড়ছি", batch: "২০২৭ ব্যাচ",
  },
  mr: {
    nav: "परिचय", title: "आमची टीम", close: "बंद करा", mascot: "शुभंकर",
    course: "CSE मध्ये बी.टेकचे शिक्षण", batch: "२०२७ ची बॅच",
  },
  te: {
    nav: "మా గురించి", title: "మా బృందం", close: "మూసివేయండి", mascot: "మాస్కట్",
    course: "CSEలో బీటెక్ చదువుతున్నాను", batch: "2027 బ్యాచ్",
  },
  ta: {
    nav: "அறிமுகம்", title: "எங்கள் குழு", close: "மூடு", mascot: "சின்னம்",
    course: "CSE பிரிவில் பி.டெக் படிக்கிறேன்", batch: "2027 ஆம் ஆண்டு வகுப்பு",
  },
  gu: {
    nav: "પરિચય", title: "અમારી ટીમ", close: "બંધ કરો", mascot: "માસ્કોટ",
    course: "CSEમાં બી.ટેકનો અભ્યાસ", batch: "૨૦૨૭ બૅચ",
  },
  kn: {
    nav: "ನಮ್ಮ ಬಗ್ಗೆ", title: "ನಮ್ಮ ತಂಡ", close: "ಮುಚ್ಚಿ", mascot: "ಮ್ಯಾಸ್ಕಾಟ್",
    course: "CSEಯಲ್ಲಿ ಬಿ.ಟೆಕ್ ಓದುತ್ತಿದ್ದೇನೆ", batch: "2027ರ ಬ್ಯಾಚ್",
  },
  ml: {
    nav: "പരിചയം", title: "ഞങ്ങളുടെ ടീം", close: "അടയ്ക്കുക", mascot: "മാസ്‌കോട്ട്",
    course: "CSEയിൽ ബി.ടെക് പഠിക്കുന്നു", batch: "2027 ബാച്ച്",
  },
  pa: {
    nav: "ਸਾਡੇ ਬਾਰੇ", title: "ਟੀਮ ਨੂੰ ਮਿਲੋ", close: "ਬੰਦ ਕਰੋ", mascot: "ਮਸਕਟ",
    course: "CSE ਵਿੱਚ ਬੀਟੈੱਕ ਦੀ ਪੜ੍ਹਾਈ", batch: "2027 ਦਾ ਬੈਚ",
  },
  od: {
    nav: "ଆମ ବିଷୟରେ", title: "ଦଳକୁ ଭେଟନ୍ତୁ", close: "ବନ୍ଦ କରନ୍ତୁ", mascot: "ମାସ୍କଟ୍",
    course: "CSEରେ ବି.ଟେକ୍ ଅଧ୍ୟୟନରତ", batch: "୨୦୨୭ ବ୍ୟାଚ୍",
  },
} satisfies Record<SpokenLanguage, {
  nav: string; title: string; close: string; mascot: string; course: string; batch: string;
}>;
