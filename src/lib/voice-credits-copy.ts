import type { SpokenLanguage } from "./profile";

type VoiceLabels = {
  free: string;
  skip: string;
  back: string;
  signIn: string;
  offline: string;
  low: string;
  hold: string;
};

export const voiceCreditsCopy: Record<SpokenLanguage, VoiceLabels> = {
  en: {
    free: "Free", skip: "Skip for free", back: "Back to practice",
    signIn: "Sign in for live calls. Guests can try the free samples.",
    offline: "Live calls are paused. You can still practise for free.",
    low: "You need 3 LoopCredits to start a live call.",
    hold: "3 LoopCredits are held until your report is ready. Ending early releases them.",
  },
  hinglish: {
    free: "Free", skip: "Free mein skip karein", back: "Practice par wapas",
    signIn: "Live call ke liye sign in karein. Guests free samples try kar sakte hain.",
    offline: "Live calls abhi band hain. Free practice kar sakte hain.",
    low: "Live call ke liye 3 LoopCredits chahiye.",
    hold: "Report aane tak 3 LoopCredits hold honge. Pehle call band karne par wapas milenge.",
  },
  hi: {
    free: "मुफ़्त", skip: "मुफ़्त में छोड़ें", back: "अभ्यास पर लौटें",
    signIn: "लाइव कॉल के लिए साइन इन करें। अतिथि मुफ़्त उदाहरण आज़मा सकते हैं।",
    offline: "लाइव कॉल अभी बंद हैं। मुफ़्त अभ्यास जारी रखें।",
    low: "लाइव कॉल शुरू करने के लिए 3 LoopCredits चाहिए।",
    hold: "रिपोर्ट तैयार होने तक 3 LoopCredits रोक कर रखेंगे। पहले कॉल बंद करने पर वे लौट आएँगे।",
  },
  bn: {
    free: "বিনামূল্যে", skip: "খরচ ছাড়াই এড়িয়ে যান", back: "অনুশীলনে ফিরুন",
    signIn: "লাইভ কলের জন্য সাইন ইন করুন। অতিথিরা বিনামূল্যে উদাহরণ দিয়ে অনুশীলন করতে পারেন।",
    offline: "লাইভ কল আপাতত বন্ধ। বিনামূল্যে অনুশীলন চালিয়ে যান।",
    low: "লাইভ কল শুরু করতে ৩ LoopCredits লাগবে।",
    hold: "রিপোর্ট তৈরি হওয়া পর্যন্ত ৩ LoopCredits ধরে রাখা হবে। আগে কল শেষ করলে সেগুলো ফেরত পাবেন।",
  },
  mr: {
    free: "मोफत", skip: "मोफत वगळा", back: "सरावाकडे परत जा",
    signIn: "लाइव्ह कॉलसाठी साइन इन करा. पाहुणे मोफत उदाहरणे वापरू शकतात.",
    offline: "लाइव्ह कॉल सध्या बंद आहेत. मोफत सराव सुरू ठेवा.",
    low: "लाइव्ह कॉलसाठी ३ LoopCredits हवेत.",
    hold: "अहवाल मिळेपर्यंत ३ LoopCredits राखून ठेवले जातील. आधी कॉल संपवल्यास ते परत मिळतील.",
  },
  ta: {
    free: "இலவசம்", skip: "இலவசமாகத் தவிர்", back: "பயிற்சிக்குத் திரும்பு",
    signIn: "நேரலை அழைப்புக்கு உள்நுழையுங்கள். விருந்தினர்கள் இலவச மாதிரிகளைப் பயன்படுத்தலாம்.",
    offline: "நேரலை அழைப்புகள் தற்போது நிறுத்தப்பட்டுள்ளன. இலவசப் பயிற்சியைத் தொடருங்கள்.",
    low: "நேரலை அழைப்புக்கு 3 LoopCredits தேவை.",
    hold: "அறிக்கை தயாராகும் வரை 3 LoopCredits ஒதுக்கப்படும். முன்பே அழைப்பை முடித்தால் அவை திரும்பக் கிடைக்கும்.",
  },
  te: {
    free: "ఉచితం", skip: "ఉచితంగా దాటవేయండి", back: "సాధనకు తిరిగి వెళ్లండి",
    signIn: "లైవ్ కాల్ కోసం సైన్ ఇన్ చేయండి. అతిథులు ఉచిత నమూనాలను ప్రయత్నించవచ్చు.",
    offline: "లైవ్ కాల్‌లు ప్రస్తుతం ఆగాయి. ఉచితంగా సాధన కొనసాగించండి.",
    low: "లైవ్ కాల్‌కు 3 LoopCredits అవసరం.",
    hold: "నివేదిక వచ్చే వరకు 3 LoopCredits పక్కన ఉంచుతాం. కాల్ ముందే ముగిస్తే అవి తిరిగి వస్తాయి.",
  },
  gu: {
    free: "મફત", skip: "મફતમાં છોડો", back: "અભ્યાસ પર પાછા જાઓ",
    signIn: "લાઇવ કૉલ માટે સાઇન ઇન કરો. મહેમાનો મફત ઉદાહરણો અજમાવી શકે છે.",
    offline: "લાઇવ કૉલ હાલ બંધ છે. મફત અભ્યાસ ચાલુ રાખો.",
    low: "લાઇવ કૉલ માટે 3 LoopCredits જોઈએ.",
    hold: "રિપોર્ટ તૈયાર થાય ત્યાં સુધી 3 LoopCredits રોકી રાખીશું. વહેલો કૉલ બંધ કરશો તો પાછા મળશે.",
  },
  kn: {
    free: "ಉಚಿತ", skip: "ಉಚಿತವಾಗಿ ಬಿಟ್ಟುಬಿಡಿ", back: "ಅಭ್ಯಾಸಕ್ಕೆ ಹಿಂತಿರುಗಿ",
    signIn: "ಲೈವ್ ಕರೆಗಾಗಿ ಸೈನ್ ಇನ್ ಮಾಡಿ. ಅತಿಥಿಗಳು ಉಚಿತ ಮಾದರಿಗಳನ್ನು ಪ್ರಯತ್ನಿಸಬಹುದು.",
    offline: "ಲೈವ್ ಕರೆಗಳನ್ನು ಸದ್ಯಕ್ಕೆ ನಿಲ್ಲಿಸಲಾಗಿದೆ. ಉಚಿತ ಅಭ್ಯಾಸ ಮುಂದುವರಿಸಿ.",
    low: "ಲೈವ್ ಕರೆಗೆ 3 LoopCredits ಬೇಕು.",
    hold: "ವರದಿ ಸಿದ್ಧವಾಗುವವರೆಗೆ 3 LoopCredits ಮೀಸಲಿಡುತ್ತೇವೆ. ಕರೆ ಬೇಗ ಮುಗಿಸಿದರೆ ಅವು ಮರಳಿ ಸಿಗುತ್ತವೆ.",
  },
  ml: {
    free: "സൗജന്യം", skip: "സൗജന്യമായി ഒഴിവാക്കുക", back: "പരിശീലനത്തിലേക്ക് മടങ്ങുക",
    signIn: "ലൈവ് കോളിന് സൈൻ ഇൻ ചെയ്യൂ. അതിഥികൾക്ക് സൗജന്യ മാതൃകകൾ ഉപയോഗിക്കാം.",
    offline: "ലൈവ് കോളുകൾ ഇപ്പോൾ നിർത്തിവച്ചിരിക്കുന്നു. സൗജന്യ പരിശീലനം തുടരാം.",
    low: "ലൈവ് കോളിന് 3 LoopCredits വേണം.",
    hold: "റിപ്പോർട്ട് വരുന്നതുവരെ 3 LoopCredits മാറ്റിവയ്ക്കും. കോൾ നേരത്തെ അവസാനിപ്പിച്ചാൽ അവ തിരികെ ലഭിക്കും.",
  },
};
