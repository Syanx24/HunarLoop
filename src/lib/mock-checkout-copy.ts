import type { SpokenLanguage } from "./profile";

type CheckoutText = {
  open: string;
  note: string;
  remaining: string;
  add: string;
  pending: string;
  success: string;
  failed: string;
  exhausted: string;
  close: string;
};

export const checkoutText: Record<SpokenLanguage, CheckoutText> = {
  en: {
    open: "Demo top-up", note: "No real payment. Add up to 10 demo credits per account.",
    remaining: "Credits left to claim", add: "Add credits", pending: "Adding credits…",
    success: "Credits added!", failed: "Couldn’t confirm your top-up. Try again.",
    exhausted: "All 10 demo credits claimed", close: "Close",
  },
  hinglish: {
    open: "Demo top-up", note: "Koi real payment nahi. Har account par 10 demo credits tak le sakte hain.",
    remaining: "Bache hue demo credits", add: "Credits lein", pending: "Credits jud rahe hain…",
    success: "Credits mil gaye!", failed: "Top-up confirm nahi hua. Phir try karein.",
    exhausted: "Saare 10 demo credits mil gaye", close: "Band karein",
  },
  hi: {
    open: "डेमो टॉप-अप", note: "कोई भुगतान नहीं होगा। हर खाते में कुल 10 डेमो क्रेडिट तक मिल सकते हैं।",
    remaining: "लेने के लिए बचे क्रेडिट", add: "क्रेडिट जोड़ें", pending: "क्रेडिट जोड़ रहे हैं…",
    success: "क्रेडिट जुड़ गए!", failed: "टॉप-अप की पुष्टि नहीं हुई। फिर से कोशिश करें।",
    exhausted: "सभी 10 डेमो क्रेडिट मिल गए", close: "बंद करें",
  },
  bn: {
    open: "ডেমো টপ-আপ", note: "কোনও টাকা লাগবে না। প্রতি অ্যাকাউন্টে মোট ১০টি পর্যন্ত ডেমো ক্রেডিট পাবেন।",
    remaining: "আরও যত ক্রেডিট নিতে পারবেন", add: "ক্রেডিট নিন", pending: "ক্রেডিট যোগ হচ্ছে…",
    success: "ক্রেডিট যোগ হয়েছে!", failed: "টপ-আপ নিশ্চিত করা যায়নি। আবার চেষ্টা করুন।",
    exhausted: "১০টি ডেমো ক্রেডিটই পেয়েছেন", close: "বন্ধ করুন",
  },
  ta: {
    open: "டெமோ டாப்-அப்", note: "பணம் செலுத்த வேண்டாம். ஒரு கணக்கிற்கு மொத்தம் 10 டெமோ கிரெடிட்கள் வரை பெறலாம்.",
    remaining: "இன்னும் பெறக்கூடிய கிரெடிட்கள்", add: "கிரெடிட்களைச் சேர்", pending: "சேர்க்கிறோம்…",
    success: "கிரெடிட்கள் சேர்க்கப்பட்டன!", failed: "டாப்-அப்பை உறுதிப்படுத்த முடியவில்லை. மீண்டும் முயலுங்கள்.",
    exhausted: "10 டெமோ கிரெடிட்களையும் பெற்றுவிட்டீர்கள்", close: "மூடு",
  },
  te: {
    open: "డెమో టాప్-అప్", note: "డబ్బు చెల్లించాల్సిన అవసరం లేదు. ఒక్కో ఖాతాకు మొత్తం 10 డెమో క్రెడిట్ల వరకు పొందవచ్చు.",
    remaining: "ఇంకా పొందగల క్రెడిట్లు", add: "క్రెడిట్లు జోడించండి", pending: "జోడిస్తున్నాం…",
    success: "క్రెడిట్లు జోడించాం!", failed: "టాప్-అప్ నిర్ధారణ కాలేదు. మళ్లీ ప్రయత్నించండి.",
    exhausted: "మొత్తం 10 డెమో క్రెడిట్లు పొందారు", close: "మూసివేయండి",
  },
  mr: {
    open: "डेमो टॉप-अप", note: "पैसे द्यावे लागणार नाहीत. प्रत्येक खात्याला एकूण १० डेमो क्रेडिटपर्यंत मिळतील.",
    remaining: "आणखी मिळू शकणारे क्रेडिट", add: "क्रेडिट जोडा", pending: "क्रेडिट जोडत आहोत…",
    success: "क्रेडिट जोडले!", failed: "टॉप-अपची पुष्टी झाली नाही. पुन्हा प्रयत्न करा.",
    exhausted: "सर्व १० डेमो क्रेडिट मिळाले", close: "बंद करा",
  },
  gu: {
    open: "ડેમો ટૉપ-અપ", note: "કોઈ પૈસા ચૂકવવાના નથી. દરેક ખાતામાં કુલ 10 ડેમો ક્રેડિટ સુધી મેળવી શકો છો.",
    remaining: "હજુ મેળવી શકાય તેવી ક્રેડિટ", add: "ક્રેડિટ ઉમેરો", pending: "ક્રેડિટ ઉમેરી રહ્યા છીએ…",
    success: "ક્રેડિટ ઉમેરાઈ ગઈ!", failed: "ટૉપ-અપની પુષ્ટિ થઈ નથી. ફરી પ્રયાસ કરો.",
    exhausted: "બધી 10 ડેમો ક્રેડિટ મળી ગઈ", close: "બંધ કરો",
  },
  kn: {
    open: "ಡೆಮೋ ಟಾಪ್-ಅಪ್", note: "ಹಣ ಪಾವತಿಸಬೇಕಿಲ್ಲ. ಪ್ರತಿ ಖಾತೆಗೆ ಒಟ್ಟು 10 ಡೆಮೋ ಕ್ರೆಡಿಟ್‌ಗಳವರೆಗೆ ಪಡೆಯಬಹುದು.",
    remaining: "ಇನ್ನೂ ಪಡೆಯಬಹುದಾದ ಕ್ರೆಡಿಟ್‌ಗಳು", add: "ಕ್ರೆಡಿಟ್ ಸೇರಿಸಿ", pending: "ಸೇರಿಸುತ್ತಿದ್ದೇವೆ…",
    success: "ಕ್ರೆಡಿಟ್ ಸೇರಿಸಲಾಗಿದೆ!", failed: "ಟಾಪ್-ಅಪ್ ಖಚಿತವಾಗಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
    exhausted: "ಎಲ್ಲ 10 ಡೆಮೋ ಕ್ರೆಡಿಟ್‌ಗಳನ್ನು ಪಡೆದಿದ್ದೀರಿ", close: "ಮುಚ್ಚಿ",
  },
  ml: {
    open: "ഡെമോ ടോപ്പ്-അപ്പ്", note: "പണം നൽകേണ്ടതില്ല. ഒരു അക്കൗണ്ടിന് ആകെ 10 ഡെമോ ക്രെഡിറ്റുകൾ വരെ ലഭിക്കും.",
    remaining: "ഇനിയും ലഭിക്കാവുന്ന ക്രെഡിറ്റുകൾ", add: "ക്രെഡിറ്റ് ചേർക്കുക", pending: "ചേർക്കുന്നു…",
    success: "ക്രെഡിറ്റുകൾ ചേർത്തു!", failed: "ടോപ്പ്-അപ്പ് സ്ഥിരീകരിക്കാനായില്ല. വീണ്ടും ശ്രമിക്കുക.",
    exhausted: "10 ഡെമോ ക്രെഡിറ്റുകളും ലഭിച്ചു", close: "അടയ്ക്കുക",
  },
  pa: {
    open: "ਡੈਮੋ ਟੌਪ-ਅੱਪ", note: "ਕੋਈ ਭੁਗਤਾਨ ਨਹੀਂ ਹੋਵੇਗਾ। ਹਰ ਖਾਤੇ ਵਿੱਚ ਕੁੱਲ 10 ਡੈਮੋ ਕ੍ਰੈਡਿਟ ਤੱਕ ਜੋੜ ਸਕਦੇ ਹੋ।",
    remaining: "ਲੈਣ ਲਈ ਬਾਕੀ ਕ੍ਰੈਡਿਟ", add: "ਕ੍ਰੈਡਿਟ ਜੋੜੋ", pending: "ਕ੍ਰੈਡਿਟ ਜੋੜੇ ਜਾ ਰਹੇ ਹਨ…",
    success: "ਕ੍ਰੈਡਿਟ ਜੋੜ ਦਿੱਤੇ!", failed: "ਟੌਪ-ਅੱਪ ਦੀ ਪੁਸ਼ਟੀ ਨਹੀਂ ਹੋ ਸਕੀ। ਮੁੜ ਕੋਸ਼ਿਸ਼ ਕਰੋ।",
    exhausted: "ਸਾਰੇ 10 ਡੈਮੋ ਕ੍ਰੈਡਿਟ ਮਿਲ ਗਏ ਹਨ", close: "ਬੰਦ ਕਰੋ",
  },
  od: {
    open: "ଡେମୋ ଟପ୍-ଅପ୍", note: "ଟଙ୍କା ଦେବାକୁ ପଡ଼ିବ ନାହିଁ। ପ୍ରତି ଖାତାରେ ମୋଟ ୧୦ଟି ପର୍ଯ୍ୟନ୍ତ ଡେମୋ କ୍ରେଡିଟ୍ ଯୋଗ କରିପାରିବେ।",
    remaining: "ନେବାକୁ ବାକି କ୍ରେଡିଟ୍", add: "କ୍ରେଡିଟ୍ ଯୋଗ କରନ୍ତୁ", pending: "କ୍ରେଡିଟ୍ ଯୋଡ଼ାଯାଉଛି…",
    success: "କ୍ରେଡିଟ୍ ଯୋଡ଼ାଗଲା!", failed: "ଟପ୍-ଅପ୍ ନିଶ୍ଚିତ କରିହେଲା ନାହିଁ। ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ।",
    exhausted: "ସବୁ ୧୦ଟି ଡେମୋ କ୍ରେଡିଟ୍ ମିଳିଛି", close: "ବନ୍ଦ କରନ୍ତୁ",
  },
};
