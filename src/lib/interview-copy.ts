import { minimumCredits } from "./credits";
import type { SpokenLanguage } from "./profile";

type InterviewLabels = {
  title: string;
  brief: string;
  limit: string;
  scoring: string;
  retry: string;
  optional: string;
  locked: string;
  skipped: string;
  early: string;
  earned: string;
  earnedDetail: string;
};

export const interviewLabels: Record<SpokenLanguage, InterviewLabels> = {
  en: {
    locked: "Unlock for free by completing Advanced",
    skipped: "Finish skipped activities for free access",
    early: `${minimumCredits.interview} LoopCredits now or free after Advanced`,
    earned: "Advanced complete · Free",
    earnedDetail: "You completed every activity. This interview won’t use any LoopCredits.",
    title: "Grand interview",
    brief: "Six questions, two per milestone. Speak for up to 30 seconds per answer. A pause sends your reply. You’ll get a score out of 100 and a tip for your next attempt.",
    limit: "You reached 30 seconds. Review your answer before sending.",
    scoring: "Each round gives 35 points per task, 20 for reasoning and 10 for clarity. You need one correct task to score. Your overall score is the average of all six answers.",
    retry: "Retake interview",
    optional: "Optional",
  },
  hinglish: {
    locked: "Free access ke liye Advanced poora karein",
    skipped: "Free access ke liye skipped activities poori karein",
    early: `Abhi ${minimumCredits.interview} LoopCredits ya Advanced ke baad free`,
    earned: "Advanced poora · Free",
    earnedDetail: "Aapne saari activities poori kar li hain. Is interview ke liye koi LoopCredits nahi lagenge.",
    title: "Grand interview",
    brief: "Har milestone se do, total chhe sawaal. Har jawab ke liye 30 seconds hain. Thoda rukte hi jawab send hoga. End mein 100 mein se score aur ek tip milegi.",
    limit: "30 seconds ho gaye. Bhejne se pehle jawab check karein.",
    scoring: "Har round mein har sahi task ke 35, reasoning ke 20 aur clarity ke 10 points hain. Kam se kam ek task sahi ho. Final score chhe jawabon ka average hai.",
    retry: "Phir interview dein",
    optional: "Optional",
  },
  hi: {
    locked: "मुफ़्त में इंटरव्यू देने के लिए उन्नत स्तर पूरा करें",
    skipped: "मुफ़्त में इंटरव्यू देने के लिए छूटी हुई गतिविधियाँ पूरी करें",
    early: `अभी ${minimumCredits.interview} LoopCredits या उन्नत स्तर के बाद मुफ़्त`,
    earned: "उन्नत स्तर पूरा · मुफ़्त",
    earnedDetail: "आपने सभी गतिविधियाँ पूरी कर ली हैं। इस इंटरव्यू के लिए कोई LoopCredits नहीं कटेंगे।",
    title: "अंतिम इंटरव्यू",
    brief: "हर पड़ाव से दो, कुल छह सवाल। हर जवाब के लिए 30 सेकंड हैं। थोड़ा रुकते ही जवाब भेजा जाएगा। अंत में 100 में से अंक और एक सुझाव मिलेगा।",
    limit: "30 सेकंड पूरे हुए। भेजने से पहले जवाब जाँचें।",
    scoring: "हर दौर में हर सही काम के 35, तर्क के 20 और स्पष्टता के 10 अंक हैं। अंक पाने के लिए एक काम सही होना ज़रूरी है। अंतिम अंक सभी छह जवाबों का औसत है।",
    retry: "फिर से इंटरव्यू दें",
    optional: "वैकल्पिक",
  },
  bn: {
    locked: "বিনামূল্যে ইন্টারভিউ দিতে উন্নত স্তর শেষ করুন",
    skipped: "বিনামূল্যে ইন্টারভিউ দিতে বাদ দেওয়া কাজগুলো শেষ করুন",
    early: `এখন ${minimumCredits.interview} LoopCredits অথবা উন্নত স্তর শেষে বিনামূল্যে`,
    earned: "উন্নত স্তর সম্পূর্ণ · বিনামূল্যে",
    earnedDetail: "আপনি সব কাজ শেষ করেছেন। এই ইন্টারভিউয়ের জন্য কোনও LoopCredits কাটা হবে না।",
    title: "চূড়ান্ত ইন্টারভিউ",
    brief: "প্রতি ধাপ থেকে দুটি করে মোট ছয়টি প্রশ্ন। প্রতিটি উত্তরের জন্য ৩০ সেকেন্ড পাবেন। একটু থামলেই উত্তর পাঠানো হবে। শেষে ১০০-র মধ্যে স্কোর আর পরামর্শ পাবেন।",
    limit: "৩০ সেকেন্ড হয়ে গেছে। পাঠানোর আগে উত্তরটা দেখে নিন।",
    scoring: "প্রতি পর্বে প্রতিটি সঠিক কাজের জন্য ৩৫, যুক্তির জন্য ২০ আর স্পষ্টতার জন্য ১০ নম্বর। নম্বর পেতে অন্তত একটি কাজ ঠিক করতে হবে। ছয়টি উত্তরের গড়ই চূড়ান্ত স্কোর।",
    retry: "আবার ইন্টারভিউ দিন",
    optional: "ঐচ্ছিক",
  },
  ta: {
    locked: "இலவசமாக நேர்காணலில் பங்கேற்க மேம்பட்ட நிலையை முடிக்கவும்",
    skipped: "இலவசமாக நேர்காணலில் பங்கேற்க தவிர்த்த பயிற்சிகளை முடிக்கவும்",
    early: `இப்போது ${minimumCredits.interview} LoopCredits அல்லது மேம்பட்ட நிலைக்குப் பிறகு இலவசம்`,
    earned: "மேம்பட்ட நிலை முடிந்தது · இலவசம்",
    earnedDetail: "எல்லாப் பயிற்சிகளையும் முடித்துவிட்டீர்கள். இந்த நேர்காணலுக்கு LoopCredits எதுவும் கழிக்கப்படாது.",
    title: "இறுதி நேர்காணல்",
    brief: "ஒவ்வொரு நிலையிலும் இரண்டு என மொத்தம் ஆறு கேள்விகள். பதிலுக்கு 30 வினாடிகள். சற்று நிறுத்தினால் பதில் அனுப்பப்படும். முடிவில் 100க்கு மதிப்பெண்ணும் ஆலோசனையும் கிடைக்கும்.",
    limit: "30 வினாடிகள் முடிந்தன. அனுப்பும் முன் உங்கள் பதிலைச் சரிபாருங்கள்.",
    scoring: "ஒவ்வொரு சுற்றிலும் சரியான செயலுக்கு தலா 35, காரணத்திற்கு 20, தெளிவுக்கு 10 மதிப்பெண்கள். குறைந்தது ஒரு செயல் சரியாக இருக்க வேண்டும். ஆறு பதில்களின் சராசரியே இறுதி மதிப்பெண்.",
    retry: "மீண்டும் நேர்காணல்",
    optional: "விருப்பத்தேர்வு",
  },
  te: {
    locked: "ఉచితంగా ఇంటర్వ్యూ ఇవ్వడానికి ఉన్నత స్థాయిని పూర్తి చేయండి",
    skipped: "ఉచితంగా ఇంటర్వ్యూ ఇవ్వడానికి దాటవేసిన పనులు పూర్తి చేయండి",
    early: `ఇప్పుడు ${minimumCredits.interview} LoopCredits లేదా ఉన్నత స్థాయి తర్వాత ఉచితం`,
    earned: "ఉన్నత స్థాయి పూర్తయింది · ఉచితం",
    earnedDetail: "మీరు అన్ని పనులూ పూర్తి చేశారు. ఈ ఇంటర్వ్యూకి మీ LoopCredits ఖర్చు కావు.",
    title: "చివరి ఇంటర్వ్యూ",
    brief: "ప్రతి దశ నుంచి రెండు చొప్పున ఆరు ప్రశ్నలు. ప్రతి జవాబుకు 30 సెకన్లు. కాసేపు ఆగితే జవాబు పంపబడుతుంది. చివర్లో 100కి స్కోరు, సూచన వస్తాయి.",
    limit: "30 సెకన్లు పూర్తయ్యాయి. పంపే ముందు జవాబును సరిచూసుకోండి.",
    scoring: "ప్రతి రౌండ్‌లో సరైన పనికి 35, తర్కానికి 20, స్పష్టతకు 10 మార్కులు. కనీసం ఒక పని సరైనది కావాలి. ఆరు జవాబుల సగటే తుది స్కోరు.",
    retry: "మళ్లీ ఇంటర్వ్యూ ఇవ్వండి",
    optional: "ఐచ్ఛికం",
  },
  mr: {
    locked: "मोफत मुलाखत देण्यासाठी प्रगत स्तर पूर्ण करा",
    skipped: "मोफत मुलाखत देण्यासाठी वगळलेले टप्पे पूर्ण करा",
    early: `आता ${minimumCredits.interview} LoopCredits किंवा प्रगत स्तरानंतर मोफत`,
    earned: "प्रगत स्तर पूर्ण · मोफत",
    earnedDetail: "तुम्ही सर्व टप्पे पूर्ण केले आहेत. या मुलाखतीसाठी कोणतेही LoopCredits वजा होणार नाहीत.",
    title: "अंतिम मुलाखत",
    brief: "प्रत्येक टप्प्यातून दोन असे एकूण सहा प्रश्न. प्रत्येक उत्तरासाठी ३० सेकंद आहेत. थोडे थांबल्यावर उत्तर पाठवले जाईल. शेवटी १०० पैकी गुण आणि सूचना मिळेल.",
    limit: "३० सेकंद झाले. पाठवण्यापूर्वी उत्तर तपासा.",
    scoring: "प्रत्येक फेरीत प्रत्येक योग्य कामासाठी ३५, तर्कासाठी २० आणि स्पष्टतेसाठी १० गुण आहेत. किमान एक काम बरोबर हवे. अंतिम गुण सहा उत्तरांची सरासरी आहे.",
    retry: "पुन्हा मुलाखत द्या",
    optional: "ऐच्छिक",
  },
  gu: {
    locked: "મફત ઇન્ટરવ્યૂ આપવા માટે અદ્યતન સ્તર પૂરું કરો",
    skipped: "મફત ઇન્ટરવ્યૂ આપવા માટે છોડેલી પ્રવૃત્તિઓ પૂરી કરો",
    early: `હમણાં ${minimumCredits.interview} LoopCredits અથવા અદ્યતન સ્તર પછી મફત`,
    earned: "અદ્યતન સ્તર પૂરું · મફત",
    earnedDetail: "તમે બધી પ્રવૃત્તિઓ પૂરી કરી છે. આ ઇન્ટરવ્યૂ માટે કોઈ LoopCredits કપાશે નહીં.",
    title: "અંતિમ ઇન્ટરવ્યુ",
    brief: "દરેક તબક્કામાંથી બે એમ કુલ છ પ્રશ્નો. દરેક જવાબ માટે 30 સેકન્ડ છે. થોડું થોભશો એટલે જવાબ મોકલાશે. અંતે ૧૦૦માંથી સ્કોર અને સૂચન મળશે.",
    limit: "30 સેકન્ડ પૂરી થઈ. મોકલતાં પહેલાં જવાબ તપાસો.",
    scoring: "દરેક રાઉન્ડમાં દરેક સાચા કામના ૩૫, તર્કના ૨૦ અને સ્પષ્ટતાના ૧૦ ગુણ છે. ઓછામાં ઓછું એક કામ સાચું હોવું જોઈએ. છ જવાબોની સરેરાશ અંતિમ સ્કોર છે.",
    retry: "ફરી ઇન્ટરવ્યુ આપો",
    optional: "વૈકલ્પિક",
  },
  kn: {
    locked: "ಉಚಿತವಾಗಿ ಸಂದರ್ಶನ ನೀಡಲು ಮುಂದುವರಿದ ಹಂತವನ್ನು ಪೂರ್ಣಗೊಳಿಸಿ",
    skipped: "ಉಚಿತವಾಗಿ ಸಂದರ್ಶನ ನೀಡಲು ಬಿಟ್ಟ ಚಟುವಟಿಕೆಗಳನ್ನು ಪೂರ್ಣಗೊಳಿಸಿ",
    early: `ಈಗ ${minimumCredits.interview} LoopCredits ಅಥವಾ ಮುಂದುವರಿದ ಹಂತದ ನಂತರ ಉಚಿತ`,
    earned: "ಮುಂದುವರಿದ ಹಂತ ಪೂರ್ಣ · ಉಚಿತ",
    earnedDetail: "ನೀವು ಎಲ್ಲ ಚಟುವಟಿಕೆಗಳನ್ನು ಪೂರ್ಣಗೊಳಿಸಿದ್ದೀರಿ. ಈ ಸಂದರ್ಶನಕ್ಕೆ ಯಾವುದೇ LoopCredits ಕಡಿತವಾಗುವುದಿಲ್ಲ.",
    title: "ಅಂತಿಮ ಸಂದರ್ಶನ",
    brief: "ಪ್ರತಿ ಹಂತದಿಂದ ಎರಡರಂತೆ ಒಟ್ಟು ಆರು ಪ್ರಶ್ನೆಗಳು. ಪ್ರತಿ ಉತ್ತರಕ್ಕೆ 30 ಸೆಕೆಂಡುಗಳು. ಸ್ವಲ್ಪ ವಿರಾಮ ಕೊಟ್ಟರೆ ಉತ್ತರ ಕಳುಹಿಸಲಾಗುತ್ತದೆ. ಕೊನೆಯಲ್ಲಿ 100ಕ್ಕೆ ಅಂಕ ಮತ್ತು ಸಲಹೆ ಪಡೆಯಿರಿ.",
    limit: "30 ಸೆಕೆಂಡುಗಳು ಮುಗಿದಿವೆ. ಕಳುಹಿಸುವ ಮೊದಲು ಉತ್ತರ ಪರಿಶೀಲಿಸಿ.",
    scoring: "ಪ್ರತಿ ಸುತ್ತಿನಲ್ಲಿ ಪ್ರತಿ ಸರಿಯಾದ ಕೆಲಸಕ್ಕೆ 35, ತರ್ಕಕ್ಕೆ 20 ಮತ್ತು ಸ್ಪಷ್ಟತೆಗೆ 10 ಅಂಕಗಳು. ಕನಿಷ್ಠ ಒಂದು ಕೆಲಸ ಸರಿಯಾಗಿರಬೇಕು. ಆರು ಉತ್ತರಗಳ ಸರಾಸರಿಯೇ ಅಂತಿಮ ಅಂಕ.",
    retry: "ಮತ್ತೆ ಸಂದರ್ಶನ ನೀಡಿ",
    optional: "ಐಚ್ಛಿಕ",
  },
  ml: {
    locked: "സൗജന്യമായി അഭിമുഖത്തിൽ പങ്കെടുക്കാൻ ഉയർന്ന നില പൂർത്തിയാക്കൂ",
    skipped: "സൗജന്യമായി അഭിമുഖത്തിൽ പങ്കെടുക്കാൻ ഒഴിവാക്കിയ പരിശീലനങ്ങൾ പൂർത്തിയാക്കൂ",
    early: `ഇപ്പോൾ ${minimumCredits.interview} LoopCredits അല്ലെങ്കിൽ ഉയർന്ന നിലയ്ക്ക് ശേഷം സൗജന്യം`,
    earned: "ഉയർന്ന നില പൂർത്തിയായി · സൗജന്യം",
    earnedDetail: "നിങ്ങൾ എല്ലാ പരിശീലനങ്ങളും പൂർത്തിയാക്കി. ഈ അഭിമുഖത്തിന് LoopCredits ഒന്നും കുറയില്ല.",
    title: "അവസാന അഭിമുഖം",
    brief: "ഓരോ ഘട്ടത്തിൽ നിന്നും രണ്ടുവീതം ആകെ ആറ് ചോദ്യങ്ങൾ. ഓരോ മറുപടിക്കും 30 സെക്കൻഡ്. അൽപം നിർത്തിയാൽ മറുപടി അയയ്ക്കും. അവസാനം 100ൽ സ്കോറും നിർദേശവും ലഭിക്കും.",
    limit: "30 സെക്കൻഡ് തികഞ്ഞു. അയയ്ക്കും മുമ്പ് മറുപടി പരിശോധിക്കുക.",
    scoring: "ഓരോ റൗണ്ടിലും ശരിയായ ഓരോ പ്രവൃത്തിക്കും 35, യുക്തിക്ക് 20, വ്യക്തതയ്ക്ക് 10 മാർക്ക്. ഒരു പ്രവൃത്തിയെങ്കിലും ശരിയാകണം. ആറ് ഉത്തരങ്ങളുടെ ശരാശരിയാണ് അവസാന സ്കോർ.",
    retry: "വീണ്ടും അഭിമുഖം നടത്തൂ",
    optional: "ഐച്ഛികം",
  },
};
