import type { SpokenLanguage } from "./profile";

function words(free: string, mock: string, judge: string, history: string, signup: string,
  daily: string, voice: string, evaluation: string, refund: string, skipped: string,
  close: string, paused: string, account: string) {
  return {free, mock, judge, history, signup, daily, voice, evaluation, refund, skipped, close, paused, account};
}
export const walletCopy = {
  en: words("Free", "Extra", "Judge", "Recent activity", "Welcome credits", "Daily refill", "Live call", "AI feedback", "Credits returned", "Skipped", "Close", "Paid practice is paused. Guided practice is free.", "Account ID"),
  hinglish: words("Free", "Extra", "Judge", "Recent activity", "Welcome credits", "Daily refill", "Live call", "AI feedback", "Credits wapas", "Skip kiya", "Band karein", "Paid practice abhi band hai. Guided practice free hai.", "Account ID"),
  bn: words("বিনামূল্যে", "অতিরিক্ত", "বিচারক", "সাম্প্রতিক লেনদেন", "স্বাগত ক্রেডিট", "দৈনিক ক্রেডিট", "লাইভ কল", "এআই মতামত", "ক্রেডিট ফেরত", "এড়িয়ে গেছেন", "বন্ধ করুন", "ক্রেডিট দিয়ে অনুশীলন আপাতত বন্ধ। নির্দেশিত অনুশীলন বিনামূল্যে।", "অ্যাকাউন্ট আইডি"),
  ta: words("இலவசம்", "கூடுதல்", "நடுவர்", "சமீபத்திய செயல்பாடு", "வரவேற்பு கிரெடிட்கள்", "தினசரி வரவு", "நேரலை அழைப்பு", "AI கருத்து", "திரும்பிய கிரெடிட்கள்", "தவிர்க்கப்பட்டது", "மூடு", "கட்டணப் பயிற்சி நிறுத்தப்பட்டுள்ளது. வழிகாட்டும் பயிற்சி இலவசம்.", "கணக்கு எண்"),
  te: words("ఉచితం", "అదనపు", "న్యాయనిర్ణేత", "ఇటీవలి లావాదేవీలు", "స్వాగత క్రెడిట్లు", "రోజువారీ క్రెడిట్లు", "లైవ్ కాల్", "AI అభిప్రాయం", "తిరిగి వచ్చిన క్రెడిట్లు", "దాటవేశారు", "మూసివేయి", "చెల్లింపు సాధన ఆగింది. మార్గదర్శక సాధన ఉచితం.", "ఖాతా ఐడీ"),
  mr: words("मोफत", "अतिरिक्त", "परीक्षक", "अलीकडील व्यवहार", "स्वागत क्रेडिट", "दैनिक भर", "थेट कॉल", "AI अभिप्राय", "क्रेडिट परत", "वगळले", "बंद करा", "सशुल्क सराव सध्या बंद आहे. मार्गदर्शित सराव मोफत आहे.", "खाते आयडी"),
  hi: words("मुफ़्त", "अतिरिक्त", "निर्णायक", "हाल के लेनदेन", "स्वागत क्रेडिट", "दैनिक क्रेडिट", "लाइव कॉल", "AI सुझाव", "क्रेडिट वापस", "छोड़ा गया", "बंद करें", "सशुल्क अभ्यास रुका है। निर्देशित अभ्यास मुफ़्त है।", "खाता आईडी"),
  gu: words("મફત", "વધારાની", "નિર્ણાયક", "તાજેતરના વ્યવહારો", "સ્વાગત ક્રેડિટ", "દૈનિક ક્રેડિટ", "લાઇવ કૉલ", "AI પ્રતિસાદ", "ક્રેડિટ પરત", "છોડ્યું", "બંધ કરો", "ચૂકવણીવાળો અભ્યાસ બંધ છે. માર્ગદર્શિત અભ્યાસ મફત છે.", "ખાતા આઈડી"),
  kn: words("ಉಚಿತ", "ಹೆಚ್ಚುವರಿ", "ತೀರ್ಪುಗಾರ", "ಇತ್ತೀಚಿನ ವಹಿವಾಟುಗಳು", "ಸ್ವಾಗತ ಕ್ರೆಡಿಟ್", "ದೈನಂದಿನ ಕ್ರೆಡಿಟ್", "ಲೈವ್ ಕರೆ", "AI ಪ್ರತಿಕ್ರಿಯೆ", "ಮರಳಿದ ಕ್ರೆಡಿಟ್", "ಬಿಡಲಾಗಿದೆ", "ಮುಚ್ಚಿ", "ಪಾವತಿ ಅಭ್ಯಾಸ ನಿಂತಿದೆ. ಮಾರ್ಗದರ್ಶಿತ ಅಭ್ಯಾಸ ಉಚಿತ.", "ಖಾತೆ ಐಡಿ"),
  ml: words("സൗജന്യം", "അധികം", "വിധികർത്താവ്", "സമീപകാല ഇടപാടുകൾ", "സ്വാഗത ക്രെഡിറ്റ്", "പ്രതിദിന ക്രെഡിറ്റ്", "ലൈവ് കോൾ", "AI പ്രതികരണം", "തിരികെ ലഭിച്ചത്", "ഒഴിവാക്കി", "അടയ്ക്കുക", "പണമടച്ചുള്ള പരിശീലനം നിർത്തി. മാർഗനിർദേശത്തോടെയുള്ള പരിശീലനം സൗജന്യം.", "അക്കൗണ്ട് ഐഡി"),
  pa: words("ਮੁਫ਼ਤ", "ਵਾਧੂ", "ਜੱਜ", "ਹਾਲੀਆ ਲੈਣ-ਦੇਣ", "ਸਵਾਗਤੀ ਕ੍ਰੈਡਿਟ", "ਰੋਜ਼ਾਨਾ ਕ੍ਰੈਡਿਟ", "ਲਾਈਵ ਕਾਲ", "ਏਆਈ ਦੇ ਸੁਝਾਅ", "ਕ੍ਰੈਡਿਟ ਵਾਪਸ ਮਿਲੇ", "ਛੱਡਿਆ", "ਬੰਦ ਕਰੋ", "ਕ੍ਰੈਡਿਟ ਵਾਲਾ ਅਭਿਆਸ ਫ਼ਿਲਹਾਲ ਬੰਦ ਹੈ। ਮਾਰਗਦਰਸ਼ਨ ਨਾਲ ਅਭਿਆਸ ਮੁਫ਼ਤ ਹੈ।", "ਖਾਤਾ ਆਈਡੀ"),
  od: words("ମାଗଣା", "ଅତିରିକ୍ତ", "ବିଚାରକ", "ସାମ୍ପ୍ରତିକ କାରବାର", "ସ୍ୱାଗତ କ୍ରେଡିଟ୍", "ଦୈନିକ କ୍ରେଡିଟ୍", "ଲାଇଭ୍ କଲ୍", "ଏଆଇ ପରାମର୍ଶ", "ଫେରିଥିବା କ୍ରେଡିଟ୍", "ଛାଡ଼ିଛନ୍ତି", "ବନ୍ଦ କରନ୍ତୁ", "କ୍ରେଡିଟ୍ ଲାଗୁଥିବା ଅଭ୍ୟାସ ଏବେ ବନ୍ଦ ଅଛି। ମାର୍ଗଦର୍ଶନ ସହ ଅଭ୍ୟାସ ମାଗଣା।", "ଖାତା ଆଇଡି"),
} satisfies Record<SpokenLanguage, ReturnType<typeof words>>;

// The historical ledger still uses "mock" for extra credits and "daily" for
// older refills. Neither is offered as an automatic top-up in the current UI.
type RequestCopy = {
  welcome: string; request: string; amount: string; send: string; sent: string;
  review: string; pending: string; expires: string; limit: string; admin: string;
};

export const requestCopy = {
  en: {
    welcome: "You got 20 free LoopCredits!", request: "Request credits",
    amount: "Credits to request", send: "Send request", sent: "Request sent",
    review: "An admin will review your request within 24 hours.",
    pending: "Pending", expires: "Expires", limit: "All 10 extra LoopCredits received.",
    admin: "Admin dashboard",
  },
  hinglish: {
    welcome: "Aapko 20 free LoopCredits mile!", request: "Credits maangein",
    amount: "Kitne credits chahiye?", send: "Request bhejein", sent: "Request bhej di",
    review: "Admin 24 ghante ke andar aapki request check karenge.",
    pending: "Review pending", expires: "Expiry", limit: "Saare 10 extra LoopCredits mil gaye.",
    admin: "Admin dashboard",
  },
  bn: {
    welcome: "আপনি বিনামূল্যে 20 LoopCredits পেয়েছেন!", request: "ক্রেডিটের অনুরোধ করুন",
    amount: "কত ক্রেডিট চান?", send: "অনুরোধ পাঠান", sent: "অনুরোধ পাঠানো হয়েছে",
    review: "একজন অ্যাডমিন ২৪ ঘণ্টার মধ্যে আপনার অনুরোধ পর্যালোচনা করবেন।",
    pending: "অপেক্ষমাণ", expires: "মেয়াদ শেষ", limit: "অতিরিক্ত ১০টি LoopCredits পেয়েছেন।",
    admin: "অ্যাডমিন ড্যাশবোর্ড",
  },
  ta: {
    welcome: "உங்களுக்கு 20 LoopCredits இலவசமாகக் கிடைத்தன!", request: "கிரெடிட்களைக் கோருங்கள்",
    amount: "எத்தனை கிரெடிட்கள் வேண்டும்?", send: "கோரிக்கையை அனுப்பு", sent: "கோரிக்கை அனுப்பப்பட்டது",
    review: "நிர்வாகி உங்கள் கோரிக்கையை 24 மணிநேரத்திற்குள் பரிசீலிப்பார்.",
    pending: "நிலுவையில்", expires: "காலாவதியாகும் நேரம்", limit: "கூடுதலான 10 LoopCredits அனைத்தையும் பெற்றுவிட்டீர்கள்.",
    admin: "நிர்வாகப் பலகம்",
  },
  te: {
    welcome: "మీకు 20 LoopCredits ఉచితంగా లభించాయి!", request: "క్రెడిట్లు కోరండి",
    amount: "ఎన్ని క్రెడిట్లు కావాలి?", send: "అభ్యర్థన పంపండి", sent: "అభ్యర్థన పంపబడింది",
    review: "అడ్మిన్ మీ అభ్యర్థనను 24 గంటల్లో సమీక్షిస్తారు.",
    pending: "పరిశీలనలో ఉంది", expires: "గడువు", limit: "అదనపు 10 LoopCredits అందాయి.",
    admin: "అడ్మిన్ డ్యాష్‌బోర్డ్",
  },
  mr: {
    welcome: "तुम्हाला 20 LoopCredits मोफत मिळाले!", request: "क्रेडिट मागा",
    amount: "किती क्रेडिट हवे आहेत?", send: "विनंती पाठवा", sent: "विनंती पाठवली",
    review: "प्रशासक २४ तासांच्या आत तुमची विनंती तपासतील.",
    pending: "प्रलंबित", expires: "मुदत संपेल", limit: "सर्व १० अतिरिक्त LoopCredits मिळाले आहेत.",
    admin: "प्रशासक डॅशबोर्ड",
  },
  hi: {
    welcome: "आपको 20 LoopCredits मुफ़्त मिले!", request: "क्रेडिट माँगें",
    amount: "कितने क्रेडिट चाहिए?", send: "अनुरोध भेजें", sent: "अनुरोध भेज दिया गया",
    review: "एडमिन 24 घंटे के अंदर आपके अनुरोध की समीक्षा करेंगे।",
    pending: "लंबित", expires: "समय सीमा", limit: "सभी 10 अतिरिक्त LoopCredits मिल गए हैं।",
    admin: "एडमिन डैशबोर्ड",
  },
  gu: {
    welcome: "તમને 20 LoopCredits મફત મળ્યા!", request: "ક્રેડિટ માંગો",
    amount: "કેટલી ક્રેડિટ જોઈએ છે?", send: "વિનંતી મોકલો", sent: "વિનંતી મોકલી દીધી",
    review: "એડમિન 24 કલાકની અંદર તમારી વિનંતી તપાસશે.",
    pending: "વિચારાધીન", expires: "સમયમર્યાદા", limit: "બધા 10 વધારાના LoopCredits મળી ગયા છે.",
    admin: "એડમિન ડૅશબોર્ડ",
  },
  kn: {
    welcome: "ನಿಮಗೆ 20 LoopCredits ಉಚಿತವಾಗಿ ಸಿಕ್ಕಿವೆ!", request: "ಕ್ರೆಡಿಟ್‌ಗಳನ್ನು ಕೇಳಿ",
    amount: "ಎಷ್ಟು ಕ್ರೆಡಿಟ್‌ಗಳು ಬೇಕು?", send: "ವಿನಂತಿ ಕಳುಹಿಸಿ", sent: "ವಿನಂತಿ ಕಳುಹಿಸಲಾಗಿದೆ",
    review: "ನಿರ್ವಾಹಕರು 24 ಗಂಟೆಗಳ ಒಳಗೆ ನಿಮ್ಮ ವಿನಂತಿಯನ್ನು ಪರಿಶೀಲಿಸುತ್ತಾರೆ.",
    pending: "ಪರಿಶೀಲನೆಯಲ್ಲಿದೆ", expires: "ಅವಧಿ ಮುಕ್ತಾಯ", limit: "ಎಲ್ಲಾ 10 ಹೆಚ್ಚುವರಿ LoopCredits ಸಿಕ್ಕಿವೆ.",
    admin: "ನಿರ್ವಾಹಕರ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್",
  },
  ml: {
    welcome: "നിങ്ങൾക്ക് 20 LoopCredits സൗജന്യമായി ലഭിച്ചു!", request: "ക്രെഡിറ്റുകൾ ആവശ്യപ്പെടുക",
    amount: "എത്ര ക്രെഡിറ്റുകൾ വേണം?", send: "അപേക്ഷ അയയ്ക്കുക", sent: "അപേക്ഷ അയച്ചു",
    review: "അഡ്മിൻ 24 മണിക്കൂറിനകം നിങ്ങളുടെ അപേക്ഷ പരിശോധിക്കും.",
    pending: "പരിശോധനയിൽ", expires: "കാലാവധി തീരുന്നത്", limit: "അധികമായുള്ള 10 LoopCredits ലഭിച്ചു.",
    admin: "അഡ്മിൻ ഡാഷ്ബോർഡ്",
  },
  pa: {
    welcome: "ਤੁਹਾਨੂੰ 20 ਮੁਫ਼ਤ LoopCredits ਮਿਲੇ ਹਨ!", request: "ਕ੍ਰੈਡਿਟ ਮੰਗੋ",
    amount: "ਕਿੰਨੇ ਕ੍ਰੈਡਿਟ ਚਾਹੀਦੇ ਹਨ?", send: "ਬੇਨਤੀ ਭੇਜੋ", sent: "ਬੇਨਤੀ ਭੇਜ ਦਿੱਤੀ",
    review: "ਪ੍ਰਬੰਧਕ 24 ਘੰਟਿਆਂ ਦੇ ਅੰਦਰ ਤੁਹਾਡੀ ਬੇਨਤੀ ਦੀ ਸਮੀਖਿਆ ਕਰੇਗਾ।",
    pending: "ਵਿਚਾਰ ਅਧੀਨ", expires: "ਮਿਆਦ ਪੁੱਗਣ ਦਾ ਸਮਾਂ", limit: "ਸਾਰੇ 10 ਵਾਧੂ LoopCredits ਮਿਲ ਗਏ ਹਨ।",
    admin: "ਪ੍ਰਬੰਧਕ ਡੈਸ਼ਬੋਰਡ",
  },
  od: {
    welcome: "ଆପଣଙ୍କୁ ୨୦ଟି ମାଗଣା LoopCredits ମିଳିଛି!", request: "କ୍ରେଡିଟ୍ ମାଗନ୍ତୁ",
    amount: "କେତେ କ୍ରେଡିଟ୍ ଦରକାର?", send: "ଅନୁରୋଧ ପଠାନ୍ତୁ", sent: "ଅନୁରୋଧ ପଠାଗଲା",
    review: "ପ୍ରଶାସକ ୨୪ ଘଣ୍ଟା ମଧ୍ୟରେ ଆପଣଙ୍କ ଅନୁରୋଧର ସମୀକ୍ଷା କରିବେ।",
    pending: "ବିଚାରାଧୀନ", expires: "ମିଆଦ ସରିବା ସମୟ", limit: "ସମସ୍ତ ୧୦ଟି ଅତିରିକ୍ତ LoopCredits ମିଳିଛି।",
    admin: "ପ୍ରଶାସକ ଡ୍ୟାଶବୋର୍ଡ",
  },
} satisfies Record<SpokenLanguage, RequestCopy>;

type ClaimCopy = {
  title: string; amount: string; hint: string; submit: string; added: string; ledger: string;
};

export const claimCopy = {
  en: {
    title: "Claim credits", amount: "Credits to add", submit: "Add credits",
    hint: "Credits are added immediately. The daily API spending limit still applies.",
    added: "Credits added", ledger: "Admin top-up",
  },
  hinglish: {
    title: "Credits claim karein", amount: "Kitne credits jodne hain?", submit: "Credits jodein",
    hint: "Credits turant milenge. Roz ki API spending limit lagu rahegi.",
    added: "Credits mil gaye", ledger: "Admin top-up",
  },
  bn: {
    title: "ক্রেডিট নিন", amount: "কত ক্রেডিট যোগ করবেন?", submit: "ক্রেডিট যোগ করুন",
    hint: "ক্রেডিট সঙ্গে সঙ্গে যোগ হবে। API খরচের দৈনিক সীমা বহাল থাকবে।",
    added: "ক্রেডিট যোগ হয়েছে", ledger: "অ্যাডমিন টপ-আপ",
  },
  ta: {
    title: "கிரெடிட்களைப் பெறுங்கள்", amount: "எத்தனை கிரெடிட்களைச் சேர்க்க வேண்டும்?", submit: "கிரெடிட்களைச் சேர்க்கவும்",
    hint: "கிரெடிட்கள் உடனே சேரும். தினசரி API செலவு வரம்பு தொடர்ந்து பொருந்தும்.",
    added: "கிரெடிட்கள் சேர்க்கப்பட்டன", ledger: "நிர்வாகி டாப்-அப்",
  },
  te: {
    title: "క్రెడిట్లు పొందండి", amount: "ఎన్ని క్రెడిట్లు జోడించాలి?", submit: "క్రెడిట్లు జోడించండి",
    hint: "క్రెడిట్లు వెంటనే జమవుతాయి. రోజువారీ API ఖర్చు పరిమితి వర్తిస్తుంది.",
    added: "క్రెడిట్లు జమయ్యాయి", ledger: "అడ్మిన్ టాప్-అప్",
  },
  mr: {
    title: "क्रेडिट मिळवा", amount: "किती क्रेडिट जोडायचे?", submit: "क्रेडिट जोडा",
    hint: "क्रेडिट लगेच जमा होतील. API खर्चाची दैनंदिन मर्यादा कायम राहील.",
    added: "क्रेडिट जमा झाले", ledger: "प्रशासक टॉप-अप",
  },
  hi: {
    title: "क्रेडिट लें", amount: "कितने क्रेडिट जोड़ें?", submit: "क्रेडिट जोड़ें",
    hint: "क्रेडिट तुरंत जुड़ जाएँगे। API के रोज़ाना खर्च की सीमा लागू रहेगी।",
    added: "क्रेडिट जुड़ गए", ledger: "एडमिन टॉप-अप",
  },
  gu: {
    title: "ક્રેડિટ મેળવો", amount: "કેટલી ક્રેડિટ ઉમેરવી છે?", submit: "ક્રેડિટ ઉમેરો",
    hint: "ક્રેડિટ તરત જ ઉમેરાશે. API ખર્ચની દૈનિક મર્યાદા લાગુ રહેશે.",
    added: "ક્રેડિટ ઉમેરાઈ", ledger: "એડમિન ટૉપ-અપ",
  },
  kn: {
    title: "ಕ್ರೆಡಿಟ್ ಪಡೆಯಿರಿ", amount: "ಎಷ್ಟು ಕ್ರೆಡಿಟ್ ಸೇರಿಸಬೇಕು?", submit: "ಕ್ರೆಡಿಟ್ ಸೇರಿಸಿ",
    hint: "ಕ್ರೆಡಿಟ್ ತಕ್ಷಣ ಸೇರುತ್ತದೆ. API ವೆಚ್ಚದ ದೈನಂದಿನ ಮಿತಿ ಅನ್ವಯಿಸುತ್ತದೆ.",
    added: "ಕ್ರೆಡಿಟ್ ಸೇರಿಸಲಾಗಿದೆ", ledger: "ಅಡ್ಮಿನ್ ಟಾಪ್-ಅಪ್",
  },
  ml: {
    title: "ക്രെഡിറ്റുകൾ നേടുക", amount: "എത്ര ക്രെഡിറ്റുകൾ ചേർക്കണം?", submit: "ക്രെഡിറ്റുകൾ ചേർക്കുക",
    hint: "ക്രെഡിറ്റുകൾ ഉടൻ ലഭിക്കും. പ്രതിദിന API ചെലവ് പരിധി തുടരും.",
    added: "ക്രെഡിറ്റുകൾ ചേർത്തു", ledger: "അഡ്മിൻ ടോപ്പ്-അപ്പ്",
  },
  pa: {
    title: "ਕ੍ਰੈਡਿਟ ਲਵੋ", amount: "ਕਿੰਨੇ ਕ੍ਰੈਡਿਟ ਜੋੜਨੇ ਹਨ?", submit: "ਕ੍ਰੈਡਿਟ ਜੋੜੋ",
    hint: "ਕ੍ਰੈਡਿਟ ਤੁਰੰਤ ਜੋੜ ਦਿੱਤੇ ਜਾਂਦੇ ਹਨ। ਏਪੀਆਈ ਦੇ ਰੋਜ਼ਾਨਾ ਖ਼ਰਚੇ ਦੀ ਹੱਦ ਲਾਗੂ ਰਹੇਗੀ।",
    added: "ਕ੍ਰੈਡਿਟ ਜੋੜ ਦਿੱਤੇ", ledger: "ਪ੍ਰਬੰਧਕ ਵੱਲੋਂ ਜੋੜੇ ਕ੍ਰੈਡਿਟ",
  },
  od: {
    title: "କ୍ରେଡିଟ୍ ନିଅନ୍ତୁ", amount: "କେତେ କ୍ରେଡିଟ୍ ଯୋଗ କରିବେ?", submit: "କ୍ରେଡିଟ୍ ଯୋଗ କରନ୍ତୁ",
    hint: "କ୍ରେଡିଟ୍ ତୁରନ୍ତ ଯୋଡ଼ାଯିବ। ଏପିଆଇର ଦୈନିକ ଖର୍ଚ୍ଚ ସୀମା ଲାଗୁ ରହିବ।",
    added: "କ୍ରେଡିଟ୍ ଯୋଡ଼ାଗଲା", ledger: "ପ୍ରଶାସକ ଯୋଡ଼ିଥିବା କ୍ରେଡିଟ୍",
  },
} satisfies Record<SpokenLanguage, ClaimCopy>;
