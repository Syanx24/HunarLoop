import type { SpokenLanguage } from "./profile";

type VoiceLabels = {
  free: string;
  skip: string;
  back: string;
  signIn: string;
  offline: string;
  low: (required: number) => string;
  insufficient: string;
  evaluationLow: string;
  available: string;
  rate: string;
  question: string;
  used: string;
  billing: (required: number) => string;
};

export const voiceCreditsCopy: Record<SpokenLanguage, VoiceLabels> = {
  en: {
    free: "Free", skip: "Skip for free", back: "Back to practice",
    signIn: "Sign in for live calls. Guests can try the free samples.",
    offline: "Live calls are paused. You can still practice for free.",
    insufficient: "Insufficient balance.", available: "Available",
    evaluationLow: "You need 1 LoopCredit for AI feedback.",
    low: required => "You need " + required + " LoopCredits to start a live call.",
    rate: "1 LoopCredit per question", question: "Question", used: "LoopCredits used",
    billing: required => "You need " + required + " credits to start. Each answer the AI evaluates costs 1 credit, even if you leave early.",
  },
  hinglish: {
    free: "Free", skip: "Free mein skip karein", back: "Practice par wapas",
    signIn: "Live call ke liye sign in karein. Guests free samples try kar sakte hain.",
    offline: "Live calls abhi band hain. Free practice kar sakte hain.",
    insufficient: "Balance kam hai.", available: "Available",
    evaluationLow: "AI feedback ke liye 1 LoopCredit chahiye.",
    low: required => "Live call ke liye " + required + " LoopCredits chahiye.",
    rate: "Har sawaal ka 1 LoopCredit", question: "Sawaal", used: "LoopCredits use hue",
    billing: required => "Start karne ke liye " + required + " credits chahiye. AI har jawab check karne par 1 credit lega, chahe aap call jaldi band kar dein.",
  },
  hi: {
    free: "मुफ़्त", skip: "मुफ़्त में छोड़ें", back: "अभ्यास पर लौटें",
    signIn: "लाइव कॉल के लिए साइन इन करें। अतिथि मुफ़्त उदाहरण आज़मा सकते हैं।",
    offline: "लाइव कॉल अभी बंद हैं। मुफ़्त अभ्यास जारी रखें।",
    insufficient: "बैलेंस कम है।", available: "उपलब्ध",
    evaluationLow: "एआई फ़ीडबैक के लिए 1 LoopCredit चाहिए।",
    low: required => "लाइव कॉल शुरू करने के लिए " + required + " LoopCredits चाहिए।",
    rate: "हर सवाल पर 1 LoopCredit", question: "सवाल", used: "खर्च हुए LoopCredits",
    billing: required => "शुरू करने के लिए " + required + " क्रेडिट चाहिए। एआई हर जवाब जाँचने पर 1 क्रेडिट काटेगा, भले ही आप कॉल पहले खत्म कर दें।",
  },
  bn: {
    free: "বিনামূল্যে", skip: "খরচ ছাড়াই এড়িয়ে যান", back: "অনুশীলনে ফিরুন",
    signIn: "লাইভ কলের জন্য সাইন ইন করুন। অতিথিরা বিনামূল্যে উদাহরণ দিয়ে অনুশীলন করতে পারেন।",
    offline: "লাইভ কল আপাতত বন্ধ। বিনামূল্যে অনুশীলন চালিয়ে যান।",
    insufficient: "পর্যাপ্ত ব্যালান্স নেই।", available: "আছে",
    evaluationLow: "এআই মতামতের জন্য ১ LoopCredit লাগবে।",
    low: required => "লাইভ কল শুরু করতে " + required.toLocaleString("bn-IN") + " LoopCredits লাগবে।",
    rate: "প্রতি প্রশ্নে ১ LoopCredit", question: "প্রশ্ন", used: "খরচ হওয়া LoopCredits",
    billing: required => "শুরু করতে " + required.toLocaleString("bn-IN") + " ক্রেডিট লাগবে। এআই প্রতিটি উত্তর যাচাই করলে ১ ক্রেডিট কাটা হবে। আগে কল শেষ করলেও এই খরচ থাকবে।",
  },
  mr: {
    free: "मोफत", skip: "मोफत वगळा", back: "सरावाकडे परत जा",
    signIn: "लाइव्ह कॉलसाठी साइन इन करा. पाहुणे मोफत उदाहरणे वापरू शकतात.",
    offline: "लाइव्ह कॉल सध्या बंद आहेत. मोफत सराव सुरू ठेवा.",
    insufficient: "पुरेशी शिल्लक नाही.", available: "उपलब्ध",
    evaluationLow: "AI अभिप्रायासाठी १ LoopCredit हवा.",
    low: required => "लाइव्ह कॉलसाठी " + required.toLocaleString("mr-IN") + " LoopCredits हवेत.",
    rate: "प्रत्येक प्रश्नासाठी १ LoopCredit", question: "प्रश्न", used: "वापरलेले LoopCredits",
    billing: required => "सुरू करण्यासाठी " + required.toLocaleString("mr-IN") + " क्रेडिट हवे आहेत. एआयने तपासलेल्या प्रत्येक उत्तरासाठी १ क्रेडिट कापले जाईल, जरी तुम्ही कॉल लवकर संपवला तरी.",
  },
  ta: {
    free: "இலவசம்", skip: "இலவசமாகத் தவிர்", back: "பயிற்சிக்குத் திரும்பு",
    signIn: "நேரலை அழைப்புக்கு உள்நுழையுங்கள். விருந்தினர்கள் இலவச மாதிரிகளைப் பயன்படுத்தலாம்.",
    offline: "நேரலை அழைப்புகள் தற்போது நிறுத்தப்பட்டுள்ளன. இலவசப் பயிற்சியைத் தொடருங்கள்.",
    insufficient: "போதுமான இருப்பு இல்லை.", available: "இருப்பு",
    evaluationLow: "AI கருத்துக்கு 1 LoopCredit தேவை.",
    low: required => "நேரலை அழைப்புக்கு " + required + " LoopCredits தேவை.",
    rate: "ஒரு கேள்விக்கு 1 LoopCredit", question: "கேள்வி", used: "பயன்படுத்திய LoopCredits",
    billing: required => "தொடங்க " + required + " கிரெடிட்கள் தேவை. அழைப்பை முன்பே முடித்தாலும் AI மதிப்பிட்ட ஒவ்வொரு பதிலுக்கும் 1 கிரெடிட் கழிக்கப்படும்.",
  },
  te: {
    free: "ఉచితం", skip: "ఉచితంగా దాటవేయండి", back: "సాధనకు తిరిగి వెళ్లండి",
    signIn: "లైవ్ కాల్ కోసం సైన్ ఇన్ చేయండి. అతిథులు ఉచిత నమూనాలను ప్రయత్నించవచ్చు.",
    offline: "లైవ్ కాల్‌లు ప్రస్తుతం ఆగాయి. ఉచితంగా సాధన కొనసాగించండి.",
    insufficient: "తగినంత బ్యాలెన్స్ లేదు.", available: "అందుబాటులో",
    evaluationLow: "AI అభిప్రాయానికి 1 LoopCredit అవసరం.",
    low: required => "లైవ్ కాల్‌కు " + required + " LoopCredits అవసరం.",
    rate: "ప్రతి ప్రశ్నకు 1 LoopCredit", question: "ప్రశ్న", used: "వాడిన LoopCredits",
    billing: required => "ప్రారంభించడానికి " + required + " క్రెడిట్లు అవసరం. కాల్ ముందే ముగించినా AI పరిశీలించిన ప్రతి సమాధానానికి 1 క్రెడిట్ తగ్గుతుంది.",
  },
  gu: {
    free: "મફત", skip: "મફતમાં છોડો", back: "અભ્યાસ પર પાછા જાઓ",
    signIn: "લાઇવ કૉલ માટે સાઇન ઇન કરો. મહેમાનો મફત ઉદાહરણો અજમાવી શકે છે.",
    offline: "લાઇવ કૉલ હાલ બંધ છે. મફત અભ્યાસ ચાલુ રાખો.",
    insufficient: "પૂરતું બૅલેન્સ નથી.", available: "ઉપલબ્ધ",
    evaluationLow: "AI પ્રતિસાદ માટે 1 LoopCredit જોઈએ.",
    low: required => "લાઇવ કૉલ માટે " + required + " LoopCredits જોઈએ.",
    rate: "દરેક પ્રશ્ન માટે 1 LoopCredit", question: "પ્રશ્ન", used: "વપરાયેલા LoopCredits",
    billing: required => "શરૂ કરવા માટે " + required + " ક્રેડિટ જોઈએ. કૉલ વહેલો પૂરો કરો તો પણ AI એ તપાસેલા દરેક જવાબ માટે 1 ક્રેડિટ કપાશે.",
  },
  kn: {
    free: "ಉಚಿತ", skip: "ಉಚಿತವಾಗಿ ಬಿಟ್ಟುಬಿಡಿ", back: "ಅಭ್ಯಾಸಕ್ಕೆ ಹಿಂತಿರುಗಿ",
    signIn: "ಲೈವ್ ಕರೆಗಾಗಿ ಸೈನ್ ಇನ್ ಮಾಡಿ. ಅತಿಥಿಗಳು ಉಚಿತ ಮಾದರಿಗಳನ್ನು ಪ್ರಯತ್ನಿಸಬಹುದು.",
    offline: "ಲೈವ್ ಕರೆಗಳನ್ನು ಸದ್ಯಕ್ಕೆ ನಿಲ್ಲಿಸಲಾಗಿದೆ. ಉಚಿತ ಅಭ್ಯಾಸ ಮುಂದುವರಿಸಿ.",
    insufficient: "ಸಾಕಷ್ಟು ಬ್ಯಾಲೆನ್ಸ್ ಇಲ್ಲ.", available: "ಲಭ್ಯ",
    evaluationLow: "AI ಪ್ರತಿಕ್ರಿಯೆಗೆ 1 LoopCredit ಬೇಕು.",
    low: required => "ಲೈವ್ ಕರೆಗೆ " + required + " LoopCredits ಬೇಕು.",
    rate: "ಪ್ರತಿ ಪ್ರಶ್ನೆಗೆ 1 LoopCredit", question: "ಪ್ರಶ್ನೆ", used: "ಬಳಸಿದ LoopCredits",
    billing: required => "ಪ್ರಾರಂಭಿಸಲು " + required + " ಕ್ರೆಡಿಟ್ ಬೇಕು. ಕರೆ ಬೇಗ ಮುಗಿಸಿದರೂ AI ಪರಿಶೀಲಿಸಿದ ಪ್ರತಿ ಉತ್ತರಕ್ಕೆ 1 ಕ್ರೆಡಿಟ್ ಕಡಿತವಾಗುತ್ತದೆ.",
  },
  ml: {
    free: "സൗജന്യം", skip: "സൗജന്യമായി ഒഴിവാക്കുക", back: "പരിശീലനത്തിലേക്ക് മടങ്ങുക",
    signIn: "ലൈവ് കോളിന് സൈൻ ഇൻ ചെയ്യൂ. അതിഥികൾക്ക് സൗജന്യ മാതൃകകൾ ഉപയോഗിക്കാം.",
    offline: "ലൈവ് കോളുകൾ ഇപ്പോൾ നിർത്തിവച്ചിരിക്കുന്നു. സൗജന്യ പരിശീലനം തുടരാം.",
    insufficient: "മതിയായ ബാലൻസ് ഇല്ല.", available: "ലഭ്യം",
    evaluationLow: "AI പ്രതികരണത്തിന് 1 LoopCredit വേണം.",
    low: required => "ലൈവ് കോളിന് " + required + " LoopCredits വേണം.",
    rate: "ഓരോ ചോദ്യത്തിനും 1 LoopCredit", question: "ചോദ്യം", used: "ഉപയോഗിച്ച LoopCredits",
    billing: required => "തുടങ്ങാൻ " + required + " ക്രെഡിറ്റ് വേണം. കോൾ നേരത്തേ അവസാനിപ്പിച്ചാലും AI പരിശോധിക്കുന്ന ഓരോ മറുപടിക്കും 1 ക്രെഡിറ്റ് കുറയും.",
  },
  pa: {
    free: "ਮੁਫ਼ਤ", skip: "ਮੁਫ਼ਤ ਛੱਡੋ", back: "ਅਭਿਆਸ ’ਤੇ ਮੁੜੋ",
    signIn: "ਲਾਈਵ ਕਾਲ ਲਈ ਲੌਗ ਇਨ ਕਰੋ। ਮਹਿਮਾਨ ਮੁਫ਼ਤ ਨਮੂਨੇ ਅਜ਼ਮਾ ਸਕਦੇ ਹਨ।",
    offline: "ਲਾਈਵ ਕਾਲਾਂ ਫ਼ਿਲਹਾਲ ਬੰਦ ਹਨ। ਤੁਸੀਂ ਫਿਰ ਵੀ ਮੁਫ਼ਤ ਅਭਿਆਸ ਕਰ ਸਕਦੇ ਹੋ।",
    insufficient: "ਕ੍ਰੈਡਿਟ ਘੱਟ ਹਨ।", available: "ਉਪਲਬਧ",
    evaluationLow: "ਏਆਈ ਤੋਂ ਸੁਝਾਅ ਲੈਣ ਲਈ 1 LoopCredit ਚਾਹੀਦਾ ਹੈ।",
    low: required => "ਲਾਈਵ ਕਾਲ ਸ਼ੁਰੂ ਕਰਨ ਲਈ " + required + " LoopCredits ਚਾਹੀਦੇ ਹਨ।",
    rate: "ਹਰ ਸਵਾਲ ਲਈ 1 LoopCredit", question: "ਸਵਾਲ", used: "ਵਰਤੇ ਗਏ LoopCredits",
    billing: required => "ਸ਼ੁਰੂ ਕਰਨ ਲਈ " + required + " ਕ੍ਰੈਡਿਟ ਚਾਹੀਦੇ ਹਨ। ਏਆਈ ਵੱਲੋਂ ਜਾਂਚੇ ਹਰ ਜਵਾਬ ਲਈ 1 ਕ੍ਰੈਡਿਟ ਲੱਗਦਾ ਹੈ, ਭਾਵੇਂ ਤੁਸੀਂ ਵਿਚਾਲੇ ਹੀ ਛੱਡ ਦਿਓ।",
  },
  od: {
    free: "ମାଗଣା", skip: "ମାଗଣାରେ ଛାଡ଼ନ୍ତୁ", back: "ଅଭ୍ୟାସକୁ ଫେରନ୍ତୁ",
    signIn: "ଲାଇଭ୍ କଲ୍ ପାଇଁ ଲଗ୍ ଇନ୍ କରନ୍ତୁ। ଅତିଥିମାନେ ମାଗଣା ନମୁନା ଅଭ୍ୟାସ କରିପାରିବେ।",
    offline: "ଲାଇଭ୍ କଲ୍ ଏବେ ବନ୍ଦ ଅଛି। ଆପଣ ଏବେ ବି ମାଗଣାରେ ଅଭ୍ୟାସ କରିପାରିବେ।",
    insufficient: "ଯଥେଷ୍ଟ କ୍ରେଡିଟ୍ ନାହିଁ।", available: "ଉପଲବ୍ଧ",
    evaluationLow: "ଏଆଇ ପରାମର୍ଶ ପାଇଁ ୧ଟି LoopCredit ଦରକାର।",
    low: required => "ଲାଇଭ୍ କଲ୍ ଆରମ୍ଭ କରିବାକୁ " + required + "ଟି LoopCredits ଦରକାର।",
    rate: "ପ୍ରତି ପ୍ରଶ୍ନ ପାଇଁ ୧ଟି LoopCredit", question: "ପ୍ରଶ୍ନ", used: "ବ୍ୟବହୃତ LoopCredits",
    billing: required => "ଆରମ୍ଭ କରିବାକୁ " + required + "ଟି କ୍ରେଡିଟ୍ ଦରକାର। ମଝିରେ ଛାଡ଼ିଲେ ବି ଏଆଇ ମୂଲ୍ୟାଙ୍କନ କରିଥିବା ପ୍ରତି ଉତ୍ତର ପାଇଁ ୧ଟି କ୍ରେଡିଟ୍ ଲାଗିବ।",
  },
};
