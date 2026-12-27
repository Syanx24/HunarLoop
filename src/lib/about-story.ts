import type { SpokenLanguage } from "./profile";

type Story = {
  brand: string;
  productNames: Record<"listen" | "speak" | "respond" | "prism", string>;
  heading: string;
  mission: string;
  practice: string;
  sarvam: string;
  listen: string;
  speak: string;
  respond: string;
  prism: string;
};

export const aboutStory = {
  en: {
    brand: "HunarLoop",
    productNames: {
      listen: "Bulbul",
      speak: "Saaras",
      respond: "Sarvam 105B Conversations",
      prism: "Sarvam Prism",
    },
    heading: "Learn in the language you think in.",
    mission: "Wherever you live in India, you shouldn’t have to learn a new language before you can learn a new skill.",
    practice: "We’re building HunarLoop to make practice fun. Listen to a podcast in your own regional language about how an algorithm works, predict what the code will do, then try again with feedback.",
    sarvam: "How we use Sarvam",
    listen: "Voices the podcast hosts and your live practice partners.",
    speak: "Turns your spoken answers into text for review and feedback.",
    respond: "Generates follow-up questions and feedback based on your replies.",
    prism: "Checks refund practice replies for unclear or unsupported promises.",
  },
  hinglish: {
    brand: "HunarLoop",
    productNames: {
      listen: "Bulbul",
      speak: "Saaras",
      respond: "Sarvam 105B Conversations",
      prism: "Sarvam Prism",
    },
    heading: "Jis bhasha mein sochte ho, usi mein seekho.",
    mission: "India mein aap kahin bhi rehte ho, nayi skill seekhne ke liye pehle nayi language seekhna zaroori nahi hona chahiye.",
    practice: "Hum HunarLoop bana rahe hain taaki practice karne mein maza aaye. Apni language mein ek chhota podcast suno, challenge try karo aur feedback se seekh kar phir se koshish karo.",
    sarvam: "Hum Sarvam kaise use karte hain?",
    listen: "Podcast hosts aur live practice partners ko awaaz deta hai.",
    speak: "Aapke bole hue jawaab ko review aur feedback ke liye text mein badalta hai.",
    respond: "Aapke jawaab ke hisaab se agla sawaal aur feedback deta hai.",
    prism: "Refund practice mein unclear ya bina confirmation ke kiye gaye vaade pehchanta hai.",
  },
  bn: {
    brand: "হুনারলুপ",
    productNames: {
      listen: "বুলবুল",
      speak: "সারস",
      respond: "সর্বম ১০৫বি কথোপকথন",
      prism: "সর্বম প্রিজম",
    },
    heading: "যে ভাষায় ভাবেন, সেই ভাষাতেই শিখুন।",
    mission: "ভারতের যে প্রান্তেই থাকুন, নতুন কিছু শিখতে গিয়ে আগে আরেকটা ভাষা শিখতে হবে কেন?",
    practice: "অনুশীলনেও যেন আনন্দ থাকে, তাই আমরা হুনারলুপ তৈরি করছি। নিজের ভাষায় ছোট্ট একটা পডকাস্ট শুনুন, একটা সমস্যা নিজে সমাধান করে দেখুন। আটকে গেলে পরামর্শ নিয়ে আবার চেষ্টা করুন।",
    sarvam: "আমরা কীভাবে সর্বম ব্যবহার করি?",
    listen: "পডকাস্টের সঞ্চালক আর সরাসরি অনুশীলনের সঙ্গীদের কণ্ঠ দেয়।",
    speak: "আপনার বলা উত্তর লিখে দেখায়, যাতে তা যাচাই করে পরামর্শ দেওয়া যায়।",
    respond: "আপনার উত্তরের ভিত্তিতে পরের প্রশ্ন ও পরামর্শ তৈরি করে।",
    prism: "টাকা ফেরতের অনুশীলনে অস্পষ্ট বা ভিত্তিহীন প্রতিশ্রুতি চিহ্নিত করে।",
  },
  ta: {
    brand: "ஹுனர்லூப்",
    productNames: {
      listen: "புல்புல்",
      speak: "சாரஸ்",
      respond: "சர்வம் 105பி உரையாடல்கள்",
      prism: "சர்வம் பிரிசம்",
    },
    heading: "சிந்திக்கும் மொழியில் கற்போம்.",
    mission: "இந்தியாவில் நீங்கள் எங்கு வாழ்ந்தாலும், ஒரு புதிய திறனைக் கற்க முதலில் வேறொரு மொழியைக் கற்க வேண்டிய நிலை இருக்கக் கூடாது.",
    practice: "பயிற்சியைச் சுவாரசியமாக்க ஹுனர்லூப்பை உருவாக்குகிறோம். உங்கள் மொழியில் ஒரு சிறிய பாட்காஸ்டைக் கேளுங்கள். ஒரு சவாலை நீங்களே முயன்று பாருங்கள். கிடைக்கும் ஆலோசனையுடன் மீண்டும் முயலுங்கள்.",
    sarvam: "சர்வத்தை எப்படிப் பயன்படுத்துகிறோம்?",
    listen: "பாட்காஸ்ட் தொகுப்பாளர்களுக்கும் நேரடிப் பயிற்சித் துணைவர்களுக்கும் குரல் தருகிறது.",
    speak: "மதிப்பாய்வுக்கும் கருத்துப் பகிர்வுக்கும் உங்கள் பதிலை எழுத்தாக மாற்றுகிறது.",
    respond: "உங்கள் பதிலுக்கு ஏற்ப அடுத்த கேள்வியையும் ஆலோசனையையும் தருகிறது.",
    prism: "பணத்தைத் திருப்பித் தரும் பயிற்சியில் தெளிவற்ற அல்லது ஆதாரமற்ற வாக்குறுதிகளைக் கண்டறிகிறது.",
  },
  te: {
    brand: "హునర్‌లూప్",
    productNames: {
      listen: "బుల్‌బుల్",
      speak: "సారస్",
      respond: "సర్వం 105బీ సంభాషణలు",
      prism: "సర్వం ప్రిజం",
    },
    heading: "మీరు ఆలోచించే భాషలోనే నేర్చుకోండి.",
    mission: "భారతదేశంలో మీరు ఎక్కడున్నా, కొత్త నైపుణ్యం నేర్చుకోవడానికి ముందుగా మరో భాష నేర్చుకోవాల్సిన అవసరం ఉండకూడదు.",
    practice: "సాధన సరదాగా ఉండాలనే ఉద్దేశంతో హునర్‌లూప్‌ను రూపొందిస్తున్నాం. మీ భాషలో ఓ చిన్న పాడ్‌కాస్ట్ వినండి. చిన్న సవాలును స్వీకరించండి. అందిన సూచనలతో మళ్లీ ప్రయత్నించండి.",
    sarvam: "సర్వంను ఎలా ఉపయోగిస్తున్నాం?",
    listen: "పాడ్‌కాస్ట్‌ వ్యాఖ్యాతలకు, ప్రత్యక్ష సాధనలో మీతో మాట్లాడేవారికి గాత్రం అందిస్తుంది.",
    speak: "సమీక్ష, సూచనల కోసం మీరు చెప్పిన జవాబును అక్షరాల్లోకి మారుస్తుంది.",
    respond: "మీ జవాబును బట్టి తదుపరి ప్రశ్నను, సూచనలను అందిస్తుంది.",
    prism: "రిఫండ్ సాధనలో అస్పష్టమైన లేదా ఆధారం లేని హామీలను గుర్తిస్తుంది.",
  },
  mr: {
    brand: "हुनरलूप",
    productNames: {
      listen: "बुलबुल",
      speak: "सारस",
      respond: "सर्वम १०५बी संवाद",
      prism: "सर्वम प्रिझम",
    },
    heading: "ज्या भाषेत विचार करता, त्याच भाषेत शिका.",
    mission: "भारतात तुम्ही कुठेही राहत असाल, नवं कौशल्य शिकण्यासाठी आधी नवी भाषा शिकावी लागू नये.",
    practice: "सरावातही मजा यावी म्हणून आम्ही हुनरलूप तयार करत आहोत. तुमच्या भाषेत छोटा पॉडकास्ट ऐका, एखादं आव्हान स्वतः पेलून पाहा आणि मिळालेल्या सूचनांनुसार पुन्हा प्रयत्न करा.",
    sarvam: "आम्ही सर्वम कसं वापरतो?",
    listen: "पॉडकास्टचे सूत्रसंचालक आणि थेट सरावातील साथीदारांना आवाज देतं.",
    speak: "तपासणी आणि अभिप्रायासाठी तुमचं बोलणं मजकुरात रूपांतरित करतं.",
    respond: "तुमच्या उत्तरानुसार पुढचा प्रश्न विचारतं आणि अभिप्राय देतं.",
    prism: "परताव्याच्या सरावात अस्पष्ट किंवा आधार नसलेली आश्वासनं ओळखतं.",
  },
  hi: {
    brand: "हुनरलूप",
    productNames: {
      listen: "बुलबुल",
      speak: "सारस",
      respond: "सर्वम १०५बी संवाद",
      prism: "सर्वम प्रिज़्म",
    },
    heading: "जिस भाषा में सोचते हैं, उसी में सीखें।",
    mission: "भारत में आप कहीं भी रहते हों, कोई नया हुनर सीखने के लिए पहले नई भाषा सीखना ज़रूरी नहीं होना चाहिए।",
    practice: "हम हुनरलूप बना रहे हैं ताकि अभ्यास में भी मज़ा आए। अपनी भाषा में एक छोटा पॉडकास्ट सुनें, एक चुनौती हल करें और मिले सुझावों के साथ फिर कोशिश करें।",
    sarvam: "हम सर्वम का इस्तेमाल कैसे करते हैं?",
    listen: "पॉडकास्ट के मेज़बानों और लाइव अभ्यास के साथियों को आवाज़ देता है।",
    speak: "समीक्षा और सुझाव के लिए आपके बोले हुए जवाब को लिखित रूप देता है।",
    respond: "आपके जवाब के आधार पर अगला सवाल पूछता है और सुझाव देता है।",
    prism: "रिफ़ंड के अभ्यास में अस्पष्ट या बिना पुष्टि के किए गए वादे पहचानता है।",
  },
  gu: {
    brand: "હુનરલૂપ",
    productNames: {
      listen: "બુલબુલ",
      speak: "સારસ",
      respond: "સર્વમ ૧૦૫બી સંવાદ",
      prism: "સર્વમ પ્રિઝમ",
    },
    heading: "જે ભાષામાં વિચારો છો, એ જ ભાષામાં શીખો.",
    mission: "ભારતમાં તમે ક્યાંય પણ રહેતા હો, નવું કૌશલ્ય શીખવા માટે પહેલાં નવી ભાષા શીખવી ન પડે એ જરૂરી છે.",
    practice: "અભ્યાસમાં પણ મજા આવે એ માટે અમે હુનરલૂપ બનાવી રહ્યા છીએ. તમારી ભાષામાં ટૂંકો પૉડકાસ્ટ સાંભળો, નાનકડો પડકાર જાતે ઉકેલો અને મળેલાં સૂચનો સાથે ફરી પ્રયાસ કરો.",
    sarvam: "અમે સર્વમ કેવી રીતે વાપરીએ છીએ?",
    listen: "પૉડકાસ્ટના સંચાલકો અને લાઇવ પ્રેક્ટિસના સાથીઓને અવાજ આપે છે.",
    speak: "સમીક્ષા અને સૂચનો માટે તમારા બોલેલા જવાબને લખાણમાં ફેરવે છે.",
    respond: "તમારા જવાબ પ્રમાણે આગળનો પ્રશ્ન પૂછે છે અને સૂચનો આપે છે.",
    prism: "રિફંડની પ્રેક્ટિસમાં અસ્પષ્ટ કે આધાર વગરનાં વચનો ઓળખે છે.",
  },
  kn: {
    brand: "ಹುನರ್‌ಲೂಪ್",
    productNames: {
      listen: "ಬುಲ್‌ಬುಲ್",
      speak: "ಸಾರಸ್",
      respond: "ಸರ್ವಂ 105ಬಿ ಸಂಭಾಷಣೆಗಳು",
      prism: "ಸರ್ವಂ ಪ್ರಿಸಂ",
    },
    heading: "ನೀವು ಯೋಚಿಸುವ ಭಾಷೆಯಲ್ಲೇ ಕಲಿಯಿರಿ.",
    mission: "ಭಾರತದಲ್ಲಿ ನೀವು ಎಲ್ಲೇ ಇದ್ದರೂ, ಹೊಸ ಕೌಶಲ್ಯ ಕಲಿಯಲು ಮೊದಲು ಇನ್ನೊಂದು ಭಾಷೆ ಕಲಿಯಬೇಕಾದ ಪರಿಸ್ಥಿತಿ ಬರಬಾರದು.",
    practice: "ಅಭ್ಯಾಸವನ್ನು ಮೋಜಾಗಿಸಲು ನಾವು ಹುನರ್‌ಲೂಪ್ ರೂಪಿಸುತ್ತಿದ್ದೇವೆ. ನಿಮ್ಮ ಭಾಷೆಯಲ್ಲಿ ಚಿಕ್ಕ ಪಾಡ್‌ಕಾಸ್ಟ್ ಕೇಳಿ. ಪುಟ್ಟ ಸವಾಲೊಂದನ್ನು ಕೈಗೆತ್ತಿಕೊಳ್ಳಿ. ಸಿಕ್ಕ ಸಲಹೆಗಳನ್ನು ಬಳಸಿ ಮತ್ತೊಮ್ಮೆ ಪ್ರಯತ್ನಿಸಿ.",
    sarvam: "ನಾವು ಸರ್ವಂ ಅನ್ನು ಹೇಗೆ ಬಳಸುತ್ತೇವೆ?",
    listen: "ಪಾಡ್‌ಕಾಸ್ಟ್ ನಿರೂಪಕರಿಗೆ ಮತ್ತು ನೇರ ಅಭ್ಯಾಸದ ಜೊತೆಗಾರರಿಗೆ ಧ್ವನಿ ನೀಡುತ್ತದೆ.",
    speak: "ಪರಿಶೀಲನೆ ಮತ್ತು ಸಲಹೆಗಾಗಿ ನೀವು ಹೇಳಿದ ಉತ್ತರವನ್ನು ಬರಹಕ್ಕೆ ಬದಲಿಸುತ್ತದೆ.",
    respond: "ನಿಮ್ಮ ಉತ್ತರಕ್ಕೆ ತಕ್ಕಂತೆ ಮುಂದಿನ ಪ್ರಶ್ನೆ ಮತ್ತು ಸಲಹೆಗಳನ್ನು ನೀಡುತ್ತದೆ.",
    prism: "ಮರುಪಾವತಿ ಅಭ್ಯಾಸದಲ್ಲಿ ಅಸ್ಪಷ್ಟ ಅಥವಾ ಆಧಾರವಿಲ್ಲದ ಭರವಸೆಗಳನ್ನು ಗುರುತಿಸುತ್ತದೆ.",
  },
  ml: {
    brand: "ഹുനർലൂപ്പ്",
    productNames: {
      listen: "ബുൾബുൾ",
      speak: "സാരസ്",
      respond: "സർവം 105ബി സംഭാഷണങ്ങൾ",
      prism: "സർവം പ്രിസം",
    },
    heading: "നിങ്ങൾ ചിന്തിക്കുന്ന ഭാഷയിൽത്തന്നെ പഠിക്കൂ.",
    mission: "ഇന്ത്യയിൽ എവിടെയായാലും, ഒരു പുതിയ കഴിവ് നേടാൻ ആദ്യം മറ്റൊരു ഭാഷ പഠിക്കേണ്ടിവരരുത്.",
    practice: "പരിശീലനം രസകരമാക്കാനാണ് ഞങ്ങൾ ഹുനർലൂപ്പ് ഒരുക്കുന്നത്. സ്വന്തം ഭാഷയിൽ ചെറിയൊരു പോഡ്‌കാസ്റ്റ് കേൾക്കൂ. ഒരു വെല്ലുവിളി ഏറ്റെടുക്കൂ. കിട്ടുന്ന നിർദേശങ്ങൾ ഉപയോഗിച്ച് വീണ്ടും ശ്രമിക്കൂ.",
    sarvam: "ഞങ്ങൾ എങ്ങനെയാണ് സർവം ഉപയോഗിക്കുന്നത്?",
    listen: "പോഡ്‌കാസ്റ്റ് അവതാരകർക്കും തത്സമയ പരിശീലനത്തിലെ പങ്കാളികൾക്കും ശബ്ദം നൽകുന്നു.",
    speak: "അവലോകനത്തിനും നിർദേശങ്ങൾക്കുമായി നിങ്ങൾ പറഞ്ഞ മറുപടി എഴുതി കാണിക്കുന്നു.",
    respond: "നിങ്ങളുടെ മറുപടിക്കനുസരിച്ച് അടുത്ത ചോദ്യവും നിർദേശങ്ങളും നൽകുന്നു.",
    prism: "റീഫണ്ട് പരിശീലനത്തിൽ അവ്യക്തമോ അടിസ്ഥാനമില്ലാത്തതോ ആയ വാഗ്ദാനങ്ങൾ കണ്ടെത്തുന്നു.",
  },
} satisfies Record<SpokenLanguage, Story>;
