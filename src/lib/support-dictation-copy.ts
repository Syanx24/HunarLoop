import type { SpokenLanguage } from "./profile";

type DictationCopy = {
  start: string;
  stop: string;
  converting: string;
  notice: string;
  added: string;
  overflow: string;
  micError: string;
  empty: string;
  unavailable: string;
};

export const dictationCopy: Record<SpokenLanguage, DictationCopy> = {
  en: {
    start: "Dictate", stop: "Stop", converting: "Turning speech into text…",
    notice: "Sarvam converts up to 30 seconds of speech to text. HunarLoop saves only the text you submit.",
    added: "Text added. Check it before sending.",
    overflow: "Shorten the description to fit the character limit.",
    micError: "Check microphone access or type your description.",
    empty: "No speech detected. Try again or type.",
    unavailable: "Dictation is unavailable. You can still type.",
  },
  hinglish: {
    start: "Bol kar likho", stop: "Roko", converting: "Awaaz se text ban raha hai…",
    notice: "Sarvam 30 second tak ki awaaz ko text mein badalta hai. HunarLoop sirf aapka bheja hua text save karta hai.",
    added: "Text jud gaya. Bhejne se pehle check karo.",
    overflow: "Character limit mein rehne ke liye thoda chhota likho.",
    micError: "Mic ki permission check karo ya type karo.",
    empty: "Awaaz nahi mili. Phir se bolo ya type karo.",
    unavailable: "Abhi bol kar likhna available nahi hai. Type kar sakte ho.",
  },
  bn: {
    start: "বলে লিখুন", stop: "থামান", converting: "কথা থেকে লেখা তৈরি হচ্ছে…",
    notice: "Sarvam সর্বোচ্চ ৩০ সেকেন্ডের কথা লেখায় বদলে দেয়। HunarLoop শুধু আপনার পাঠানো লেখা সংরক্ষণ করে।",
    added: "লেখা যোগ হয়েছে। পাঠানোর আগে দেখে নিন।",
    overflow: "অক্ষরসীমার মধ্যে রাখতে বিবরণটি ছোট করুন।",
    micError: "মাইকের অনুমতি দেখুন বা টাইপ করুন।",
    empty: "কথা শোনা যায়নি। আবার বলুন বা টাইপ করুন।",
    unavailable: "এখন বলে লেখা যাচ্ছে না। টাইপ করতে পারেন।",
  },
  ta: {
    start: "பேசி எழுதவும்", stop: "நிறுத்து", converting: "பேச்சு எழுத்தாகிறது…",
    notice: "Sarvam 30 வினாடிகள் வரையிலான பேச்சை எழுத்தாக மாற்றும். நீங்கள் அனுப்பும் உரையை மட்டுமே HunarLoop சேமிக்கும்.",
    added: "உரை சேர்க்கப்பட்டது. அனுப்பும் முன் சரிபார்க்கவும்.",
    overflow: "எழுத்து வரம்புக்குள் வர விளக்கத்தைச் சுருக்கவும்.",
    micError: "மைக் அனுமதியைச் சரிபார்க்கவும் அல்லது தட்டச்சு செய்யவும்.",
    empty: "பேச்சு கேட்கவில்லை. மீண்டும் பேசவும் அல்லது தட்டச்சு செய்யவும்.",
    unavailable: "இப்போது பேசி எழுத முடியவில்லை. தட்டச்சு செய்யலாம்.",
  },
  te: {
    start: "మాట్లాడి రాయండి", stop: "ఆపండి", converting: "మాటలను అక్షరాలుగా మారుస్తున్నాం…",
    notice: "Sarvam 30 సెకన్ల వరకు మీ మాటలను అక్షరాలుగా మారుస్తుంది. మీరు పంపిన వచనాన్ని మాత్రమే HunarLoop భద్రపరుస్తుంది.",
    added: "వచనం జోడించాం. పంపే ముందు సరిచూడండి.",
    overflow: "అక్షరాల పరిమితిలో ఉండేలా వివరణను కుదించండి.",
    micError: "మైక్ అనుమతిని తనిఖీ చేయండి లేదా టైప్ చేయండి.",
    empty: "మాటలు వినిపించలేదు. మళ్లీ మాట్లాడండి లేదా టైప్ చేయండి.",
    unavailable: "ఇప్పుడు మాట్లాడి రాయడం కుదరదు. టైప్ చేయవచ్చు.",
  },
  mr: {
    start: "बोलून लिहा", stop: "थांबवा", converting: "बोलणे मजकुरात बदलत आहोत…",
    notice: "Sarvam जास्तीत जास्त ३० सेकंदांचे बोलणे मजकुरात बदलते. HunarLoop फक्त तुम्ही पाठवलेला मजकूर जतन करते.",
    added: "मजकूर जोडला. पाठवण्याआधी तपासा.",
    overflow: "अक्षरमर्यादेत बसण्यासाठी वर्णन छोटे करा.",
    micError: "माइकची परवानगी तपासा किंवा टाइप करा.",
    empty: "आवाज ऐकू आला नाही. पुन्हा बोला किंवा टाइप करा.",
    unavailable: "सध्या बोलून लिहिता येत नाही. टाइप करू शकता.",
  },
  hi: {
    start: "बोलकर लिखें", stop: "रोकें", converting: "आवाज़ को टेक्स्ट में बदल रहे हैं…",
    notice: "Sarvam 30 सेकंड तक की आवाज़ को टेक्स्ट में बदलता है। HunarLoop सिर्फ़ आपका भेजा हुआ टेक्स्ट सेव करता है।",
    added: "टेक्स्ट जुड़ गया। भेजने से पहले जाँच लें।",
    overflow: "अक्षर सीमा में रखने के लिए विवरण छोटा करें।",
    micError: "माइक की अनुमति जाँचें या टाइप करें।",
    empty: "आवाज़ सुनाई नहीं दी। फिर से बोलें या टाइप करें।",
    unavailable: "अभी बोलकर लिखना उपलब्ध नहीं है। आप टाइप कर सकते हैं।",
  },
  gu: {
    start: "બોલીને લખો", stop: "રોકો", converting: "અવાજને લખાણમાં ફેરવી રહ્યા છીએ…",
    notice: "Sarvam ૩૦ સેકન્ડ સુધીના અવાજને લખાણમાં ફેરવે છે. HunarLoop ફક્ત તમે મોકલેલું લખાણ સાચવે છે.",
    added: "લખાણ ઉમેરાયું. મોકલતાં પહેલાં તપાસો.",
    overflow: "અક્ષર મર્યાદામાં રાખવા વર્ણન ટૂંકું કરો.",
    micError: "માઇકની પરવાનગી તપાસો અથવા ટાઇપ કરો.",
    empty: "અવાજ સંભળાયો નહીં. ફરી બોલો અથવા ટાઇપ કરો.",
    unavailable: "હમણાં બોલીને લખી શકાતું નથી. તમે ટાઇપ કરી શકો છો.",
  },
  kn: {
    start: "ಮಾತನಾಡಿ ಬರೆಯಿರಿ", stop: "ನಿಲ್ಲಿಸಿ", converting: "ಮಾತನ್ನು ಬರಹಕ್ಕೆ ಬದಲಿಸುತ್ತಿದ್ದೇವೆ…",
    notice: "Sarvam 30 ಸೆಕೆಂಡುಗಳವರೆಗಿನ ಮಾತನ್ನು ಬರಹಕ್ಕೆ ಬದಲಿಸುತ್ತದೆ. ನೀವು ಕಳುಹಿಸಿದ ಪಠ್ಯವನ್ನು ಮಾತ್ರ HunarLoop ಉಳಿಸುತ್ತದೆ.",
    added: "ಪಠ್ಯ ಸೇರಿಸಲಾಗಿದೆ. ಕಳುಹಿಸುವ ಮೊದಲು ಪರಿಶೀಲಿಸಿ.",
    overflow: "ಅಕ್ಷರ ಮಿತಿಗೆ ಹೊಂದುವಂತೆ ವಿವರಣೆಯನ್ನು ಚಿಕ್ಕದಾಗಿಸಿ.",
    micError: "ಮೈಕ್ ಅನುಮತಿ ಪರಿಶೀಲಿಸಿ ಅಥವಾ ಟೈಪ್ ಮಾಡಿ.",
    empty: "ಮಾತು ಕೇಳಿಸಲಿಲ್ಲ. ಮತ್ತೆ ಮಾತನಾಡಿ ಅಥವಾ ಟೈಪ್ ಮಾಡಿ.",
    unavailable: "ಈಗ ಮಾತನಾಡಿ ಬರೆಯಲು ಆಗುತ್ತಿಲ್ಲ. ಟೈಪ್ ಮಾಡಬಹುದು.",
  },
  ml: {
    start: "പറഞ്ഞെഴുതുക", stop: "നിർത്തുക", converting: "സംസാരം എഴുത്താക്കുന്നു…",
    notice: "Sarvam 30 സെക്കൻഡ് വരെയുള്ള സംസാരം എഴുത്താക്കുന്നു. നിങ്ങൾ അയയ്ക്കുന്ന എഴുത്ത് മാത്രം HunarLoop സൂക്ഷിക്കും.",
    added: "എഴുത്ത് ചേർത്തു. അയയ്ക്കും മുമ്പ് പരിശോധിക്കുക.",
    overflow: "അക്ഷരപരിധിയിൽ ഒതുങ്ങാൻ വിവരണം ചുരുക്കുക.",
    micError: "മൈക്കിന്റെ അനുമതി പരിശോധിക്കുക അല്ലെങ്കിൽ ടൈപ്പ് ചെയ്യുക.",
    empty: "സംസാരം കേട്ടില്ല. വീണ്ടും പറയുക അല്ലെങ്കിൽ ടൈപ്പ് ചെയ്യുക.",
    unavailable: "ഇപ്പോൾ പറഞ്ഞെഴുതാൻ കഴിയില്ല. ടൈപ്പ് ചെയ്യാം.",
  },
  pa: {
    start: "ਬੋਲ ਕੇ ਲਿਖੋ", stop: "ਰੋਕੋ", converting: "ਆਵਾਜ਼ ਨੂੰ ਲਿਖਤ ਵਿੱਚ ਬਦਲ ਰਹੇ ਹਾਂ…",
    notice: "Sarvam 30 ਸਕਿੰਟ ਤੱਕ ਦੀ ਆਵਾਜ਼ ਨੂੰ ਲਿਖਤ ਵਿੱਚ ਬਦਲਦਾ ਹੈ। HunarLoop ਸਿਰਫ਼ ਤੁਹਾਡੀ ਭੇਜੀ ਲਿਖਤ ਸੰਭਾਲਦਾ ਹੈ।",
    added: "ਲਿਖਤ ਸ਼ਾਮਲ ਹੋ ਗਈ। ਭੇਜਣ ਤੋਂ ਪਹਿਲਾਂ ਜਾਂਚ ਲਓ।",
    overflow: "ਅੱਖਰਾਂ ਦੀ ਹੱਦ ਵਿੱਚ ਰੱਖਣ ਲਈ ਵੇਰਵਾ ਛੋਟਾ ਕਰੋ।",
    micError: "ਮਾਈਕ ਦੀ ਇਜਾਜ਼ਤ ਜਾਂਚੋ ਜਾਂ ਟਾਈਪ ਕਰੋ।",
    empty: "ਆਵਾਜ਼ ਸੁਣਾਈ ਨਹੀਂ ਦਿੱਤੀ। ਫਿਰ ਬੋਲੋ ਜਾਂ ਟਾਈਪ ਕਰੋ।",
    unavailable: "ਹੁਣ ਬੋਲ ਕੇ ਲਿਖਣਾ ਉਪਲਬਧ ਨਹੀਂ ਹੈ। ਤੁਸੀਂ ਟਾਈਪ ਕਰ ਸਕਦੇ ਹੋ।",
  },
  od: {
    start: "କହି ଲେଖନ୍ତୁ", stop: "ଅଟକାନ୍ତୁ", converting: "କଥାକୁ ଲେଖାରେ ବଦଳାଯାଉଛି…",
    notice: "Sarvam ୩୦ ସେକେଣ୍ଡ ପର୍ଯ୍ୟନ୍ତ କଥାକୁ ଲେଖାରେ ବଦଳାଏ। HunarLoop କେବଳ ଆପଣ ପଠାଇଥିବା ଲେଖା ସଞ୍ଚୟ କରେ।",
    added: "ଲେଖା ଯୋଡ଼ାଗଲା। ପଠାଇବା ପୂର୍ବରୁ ଯାଞ୍ଚ କରନ୍ତୁ।",
    overflow: "ଅକ୍ଷର ସୀମା ଭିତରେ ରଖିବାକୁ ବିବରଣୀ ଛୋଟ କରନ୍ତୁ।",
    micError: "ମାଇକ୍ ଅନୁମତି ଯାଞ୍ଚ କରନ୍ତୁ କିମ୍ବା ଟାଇପ୍ କରନ୍ତୁ।",
    empty: "କଥା ଶୁଣାଗଲା ନାହିଁ। ପୁଣି କୁହନ୍ତୁ କିମ୍ବା ଟାଇପ୍ କରନ୍ତୁ।",
    unavailable: "ଏବେ କହି ଲେଖି ହେଉନାହିଁ। ଟାଇପ୍ କରିପାରିବେ।",
  },
};
