import "server-only";
import { practicePartner, type RolePath } from "@/lib/roleplay";
import type { SpokenLanguage } from "@/lib/profile";
import { salesLesson } from "@/lib/sales";

type Stage = {
  prompt: string;
  retry: string;
  example: string;
  // Fictional examples are for guided practice only. Personal responses
  // have a separate objective and a template without invented facts.
  objective?: string;
  template?: string;
  distractor: string;
  signs: RegExp[];
  risk?: RegExp;
};

const interviews: { goal: string; stages: Stage[] }[] = [
  {
    goal: "Introduce yourself in a campus interview. Show what you can do and why it matters to this team.",
    stages: [
      {
        prompt: "Welcome! Tell me a little about yourself and the role you want.",
        objective: "Identify your background and the role you are interested in.",
        template: "I'm a [background] looking for a role in [field].",
        retry: "",
        example: "I'm Nita, a final-year commerce student applying for your customer support role.",
        distractor: "My whole life story is on my CV.",
        signs: [/\b(i am|i'm|my name|student|graduate|studying)\b/i, /role|position|apply|applying|work|career|join|intern/i],
      },
      {
        prompt: "What have you done that shows you can help our team?",
        objective: "Describe a specific action you took and how it helped someone.",
        template: "When [problem] happened, I [action], which helped [person or team] by [result].",
        retry: "Help me understand what you could bring to this role. Can you give a specific example?",
        example: "I answered festival enquiries at college and cut the queue by opening a second help desk.",
        distractor: "I'm really good at everything.",
        signs: [/\bi\b/i, /help|organis|organiz|built|led|made|managed|solved|answered|support|created/i, /saved|cut|reduced|grew|increased|improved|result|so that|\d/i],
      },
      {
        prompt: "How would you put that experience to work here in your first month?",
        objective: "Connect your experience to one practical first-month action for this team.",
        template: "In my first month, I'd use [skill] to help your team with [specific task].",
        retry: "I'm still looking for something concrete. What is one thing you would do in month one?",
        example: "I'd track the questions customers ask most and draft short answers for your team to review.",
        distractor: "I'd wait for someone to tell me.",
        signs: [/\bi\b/i, /learn|track|shadow|review|draft|ask|practi[cs]e|build|make|study|improve/i, /team|customer|people|client|here|company|you/i],
      },
    ],
  },
  {
    goal: "At an interview, explain a project, your contribution and a measurable outcome.",
    stages: [
      {
        prompt: "Tell me about a project you worked on. Who needed it, and why?",
        objective: "Identify what you built, who it served and the problem it addressed. No individual contribution or outcome is needed yet.",
        template: "We built [solution] for [group] because [problem].",
        retry: "",
        example: "We built a booking form because students kept losing their library study slots.",
        distractor: "It was a very exciting project.",
        signs: [/built|made|created|worked|developed|designed|organized|organised|ran/i, /because|needed|problem|help|couldn.t|lost|losing|issue|for /i],
      },
      {
        prompt: "And what part did you handle yourself?",
        objective: "Identify a concrete action you personally took on the project. Qualitative or quantitative details are both valid.",
        template: "I was responsible for [task]. I [specific action] to address [need].",
        retry: "Let's get specific about the project. Which part was your own work?",
        example: "I interviewed five students and changed the form to flag duplicate bookings.",
        distractor: "The team handled everything.",
        signs: [/\bi\b/i, /wrote|designed|led|reworked|changed|created|analysed|analyzed|tested|built|managed|fixed|interviewed/i],
      },
      {
        prompt: "How did you check if the change helped people?",
        objective: "Describe a measured outcome or an actual comparison. If you have no data, acknowledge that and propose a metric to track.",
        template: "We have [available evidence]. I'd compare [metric] before and after the change to check the impact.",
        retry: "I'd like to understand the impact. What did you measure before and after the project?",
        example: "We checked booking logs. Duplicate slots dropped from twelve to two the following week.",
        distractor: "Everyone must have liked it.",
        signs: [/check|track|compar|count|survey|measur|test|from/i, /drop|increas|reduc|fell|grew|improv|feedback|result|\d/i],
      },
    ],
  },
  {
    goal: "Handle a ₹1,499 refund on ticket R42. Only a status SMS by 6 PM today is confirmed. The credit date is unknown.",
    stages: [
      {
        prompt: "I've called twice about my ₹1,499 refund! Is anybody taking this seriously?",
        retry: "",
        example: "I'm sorry you've had to call twice. I understand the frustration and I'll check R42 now.",
        distractor: "Just wait and stop calling.",
        signs: [/sorry|understand|apologi|frustrat|stress|hear you/i, /check|review|look|R42|help/i],
      },
      {
        prompt: "Thanks for checking. Will the money be in my account by six?",
        retry: "I still need a straight answer. Is the refund guaranteed by six?",
        example: "I can't confirm when the money will arrive. Only the status SMS by 6 PM today is confirmed.",
        distractor: "Yes, the money will definitely arrive by six.",
        signs: [/sms|text|message/i, /\b6\b|six/i, /can't|cannot|unable|unknown|not (yet )?(sure|confirmed|guaranteed)|no confirmed|unconfirmed/i],
        risk: /(?:money|refund|credit).{0,24}(?:definitely|will arrive|will be|guaranteed by)|^yes\b/i,
      },
      {
        prompt: "What reference can I use if the update doesn't arrive?",
        retry: "Please confirm what I can actually expect and how to follow up if nothing comes through.",
        example: "If there is no status SMS by six, please contact support with ticket R42. The payment time is still unknown.",
        distractor: "I can't help if you don't get it.",
        signs: [/r\s?42/i, /call|contact|reply|follow up|reach|message|support/i],
      },
    ],
  },
  {
    goal: "Give supportive feedback on a colleague’s presentation. Identify one confusing detail, explain its impact and suggest a change.",
    stages: [
      {
        prompt: "You watched my presentation. What did you notice on the route map slide?",
        retry: "",
        example: "Your introduction was clear. I noticed the bus route and walking route use the same colour.",
        distractor: "Honestly, it was horrible.",
        signs: [/map|route|slide|line|path/i, /colo[u]?r|similar|same|label|font|small|clarity|contrast/i],
      },
      {
        prompt: "How did that affect your understanding?",
        retry: "I'm not sure what confused you. Where did I lose you?",
        example: "I couldn't tell which route led to the station, so I missed the next step.",
        distractor: "No one would understand you.",
        signs: [/\b(i|audience|we|viewers?)\b/i, /miss|confus|couldn|cannot|unsure|hard|unclear|difficult|mix/i],
      },
      {
        prompt: "What small change should I try before tomorrow?",
        retry: "I only have a few minutes to revise it. What would you change first?",
        example: "Could we make the bus route blue and add a label, then check it together?",
        distractor: "Redo the entire presentation.",
        signs: [/could|try|suggest|how about|let.s|please|would/i, /blue|label|colo[u]?r|font|bigger|contrast|arrow|map|line/i],
      },
    ],
  },
  {
    goal: "Decline a conflicting task respectfully. You cover reception until 1 PM and can collect lunch at 1:15 PM.",
    stages: [
      {
        prompt: "Can you leave the welcome desk now and collect lunch for the guests?",
        retry: "",
        example: "I know the guests are waiting, but I'm covering the welcome desk until one.",
        distractor: "No. That's your problem.",
        signs: [/desk|reception|cover|duty/i, /\bone\b|1(?:[ :.]?00)?/i],
      },
      {
        prompt: "When could you collect it instead?",
        retry: "I do need a plan for lunch. When can you actually go?",
        example: "I can collect lunch at 1:15, once my shift ends.",
        distractor: "I'll do both at the same time.",
        signs: [/1[:. ]?15|one fifteen|quarter past one/i, /pick|collect|go|lunch|bring|get/i],
      },
      {
        prompt: "If the guests need lunch earlier, what else could we do?",
        retry: "That leaves me unsure about lunch. Can you suggest a backup and check with me?",
        example: "Could we ask another volunteer to collect it now? Would that work for you?",
        distractor: "You'll have to sort it out yourself.",
        signs: [/another|someone|cover|volunteer|delivery|deliver|send|colleague|swap/i, /can|could|would|shall|okay|ok\b|how about|\?/i],
      },
    ],
  },
  {
    goal: "Brief the next shift before a 9 AM workshop. Ravi needs to refill the printer tray and confirm it is ready.",
    stages: [
      {
        prompt: "The next shift has arrived. What should the team know about tomorrow's workshop?",
        retry: "",
        example: "The workshop starts at nine tomorrow. We need a working printer for the handouts.",
        distractor: "Everything is probably fine.",
        signs: [/\b9\b|nine/i, /workshop|printer|print|handout/i],
      },
      {
        prompt: "Who will handle the printer and what exactly should they do?",
        retry: "I need a clear handover. Who owns the printer task and what is their next action?",
        example: "Ravi, please refill the printer's paper tray before the workshop starts.",
        distractor: "Somebody should sort the printer out.",
        signs: [/ravi/i, /paper|tray/i, /fill|load|put|add|restock/i],
      },
      {
        prompt: "How will the rest of us know we're ready?",
        retry: "We can't leave this to chance. When and how should we confirm it's done?",
        example: "Ravi, could you send the team a confirmation message before nine once the test page prints?",
        distractor: "I'll assume it works unless someone complains.",
        signs: [/confirm|message|let .*know|tell|notify|update|text|ping/i, /before|by |nine|\b9\b/i],
      },
    ],
  },
];

type LocalCopy = {
  labels: [string, string, string, string, string, string];
  ready: string;
  unsure: string;
  ask: string;
  decide: string;
  improve: string;
  practice: string;
  strength: string;
};

export const copy: Record<SpokenLanguage, LocalCopy> = {
  en: {
    labels: ["Clarity", "Grammar", "Empathy", "Problem-solving", "Relevance", "Task accuracy"],
    ready: "Thanks for asking.",
    unsure: "I'm not convinced yet.",
    ask: "What else would you like to know?",
    decide: "What do you suggest?",
    improve: "Try saying",
    practice: "Practice this next",
    strength: "Keep using this approach.",
  },
  hinglish: {
    labels: ["साफ़ बात", "Grammar", "समझदारी", "Problem-solving", "सही मुद्दा", "सही जानकारी"],
    ready: "पूछने के लिए thanks।",
    unsure: "अभी मुझे भरोसा नहीं हुआ।",
    ask: "और क्या जानना चाहेंगे?",
    decide: "आप क्या suggest करेंगे?",
    improve: "ऐसे try करें",
    practice: "अगली बार इस पर focus करें",
    strength: "यही तरीका जारी रखें।",
  },
  hi: {
    labels: ["स्पष्टता", "व्याकरण", "सहानुभूति", "समाधान", "प्रासंगिकता", "सटीकता"],
    ready: "पूछने के लिए धन्यवाद।",
    unsure: "मुझे अभी भरोसा नहीं हुआ।",
    ask: "और क्या जानना चाहेंगे?",
    decide: "आपकी क्या सलाह है?",
    improve: "ऐसे कहें",
    practice: "इसका अभ्यास करें",
    strength: "यही तरीका अपनाते रहें।",
  },
  bn: {
    labels: ["স্পষ্টতা", "ব্যাকরণ", "সহমর্মিতা", "সমাধান", "প্রাসঙ্গিকতা", "নির্ভুলতা"],
    ready: "জানতে চাওয়ার জন্য ধন্যবাদ।",
    unsure: "আমি এখনও নিশ্চিত নই।",
    ask: "আর কী জানতে চান?",
    decide: "আপনার পরামর্শ কী?",
    improve: "এভাবে বলুন",
    practice: "এবার অনুশীলন করুন",
    strength: "এভাবেই চালিয়ে যান।",
  },
  ta: {
    labels: ["தெளிவு", "இலக்கணம்", "பரிவு", "தீர்வு", "பொருத்தம்", "துல்லியம்"],
    ready: "கேட்டதற்கு நன்றி.",
    unsure: "எனக்கு இன்னும் நம்பிக்கை வரவில்லை.",
    ask: "வேறு என்ன தெரிந்துகொள்ள விரும்புகிறீர்கள்?",
    decide: "உங்கள் பரிந்துரை என்ன?",
    improve: "இப்படிச் சொல்லுங்கள்",
    practice: "அடுத்து இதைப் பயிற்சி செய்யுங்கள்",
    strength: "இதே முறையைத் தொடருங்கள்.",
  },
  te: {
    labels: ["స్పష్టత", "వ్యాకరణం", "సానుభూతి", "పరిష్కారం", "సందర్భం", "ఖచ్చితత్వం"],
    ready: "అడిగినందుకు ధన్యవాదాలు.",
    unsure: "నాకు ఇంకా నమ్మకం కుదరలేదు.",
    ask: "ఇంకా ఏం తెలుసుకోవాలనుకుంటున్నారు?",
    decide: "మీ సలహా ఏమిటి?",
    improve: "ఇలా చెప్పండి",
    practice: "తర్వాత దీనిని సాధన చేయండి",
    strength: "ఇలాగే కొనసాగించండి.",
  },
  mr: {
    labels: ["स्पष्टता", "व्याकरण", "सहानुभूती", "उपाय", "सुसंगती", "अचूकता"],
    ready: "विचारल्याबद्दल धन्यवाद.",
    unsure: "मला अजून खात्री वाटत नाही.",
    ask: "आणखी काय जाणून घ्यायचं आहे?",
    decide: "तुमचा सल्ला काय आहे?",
    improve: "असं म्हणा",
    practice: "पुढे याचा सराव करा",
    strength: "हीच पद्धत वापरत राहा.",
  },
  gu: {
    labels: ["સ્પષ્ટતા", "વ્યાકરણ", "સહાનુભૂતિ", "ઉકેલ", "સુસંગતતા", "ચોકસાઈ"],
    ready: "પૂછવા બદલ આભાર.",
    unsure: "મને હજુ ખાતરી નથી.",
    ask: "બીજું શું જાણવા માંગો છો?",
    decide: "તમારી સલાહ શું છે?",
    improve: "આ રીતે કહો",
    practice: "હવે આનો અભ્યાસ કરો",
    strength: "આ રીત ચાલુ રાખો.",
  },
  kn: {
    labels: ["ಸ್ಪಷ್ಟತೆ", "ವ್ಯಾಕರಣ", "ಸಹಾನುಭೂತಿ", "ಪರಿಹಾರ", "ಪ್ರಸ್ತುತತೆ", "ನಿಖರತೆ"],
    ready: "ಕೇಳಿದ್ದಕ್ಕೆ ಧನ್ಯವಾದಗಳು.",
    unsure: "ನನಗೆ ಇನ್ನೂ ನಂಬಿಕೆ ಬಂದಿಲ್ಲ.",
    ask: "ಇನ್ನೇನು ತಿಳಿಯಬೇಕು?",
    decide: "ನಿಮ್ಮ ಸಲಹೆ ಏನು?",
    improve: "ಹೀಗೆ ಹೇಳಿ",
    practice: "ಮುಂದೆ ಇದನ್ನು ಅಭ್ಯಾಸ ಮಾಡಿ",
    strength: "ಇದೇ ರೀತಿ ಮುಂದುವರಿಸಿ.",
  },
  pa: {
    labels: ["ਸਪਸ਼ਟਤਾ", "ਵਿਆਕਰਨ", "ਹਮਦਰਦੀ", "ਸਮੱਸਿਆ ਦਾ ਹੱਲ", "ਵਿਸ਼ੇ ਨਾਲ ਸਬੰਧ", "ਕੰਮ ਦੀ ਸ਼ੁੱਧਤਾ"],
    ready: "ਪੁੱਛਣ ਲਈ ਧੰਨਵਾਦ।",
    unsure: "ਮੈਨੂੰ ਅਜੇ ਵੀ ਸ਼ੱਕ ਹੈ।",
    ask: "ਤੁਸੀਂ ਹੋਰ ਕੀ ਜਾਣਨਾ ਚਾਹੋਗੇ?",
    decide: "ਤੁਹਾਡੀ ਕੀ ਸਲਾਹ ਹੈ?",
    improve: "ਇੰਝ ਕਹਿ ਕੇ ਵੇਖੋ",
    practice: "ਹੁਣ ਇਸ ਦਾ ਅਭਿਆਸ ਕਰੋ",
    strength: "ਇਸੇ ਤਰ੍ਹਾਂ ਕਰਦੇ ਰਹੋ।",
  },
  od: {
    labels: ["ସ୍ପଷ୍ଟତା", "ବ୍ୟାକରଣ", "ସହାନୁଭୂତି", "ସମସ୍ୟାର ସମାଧାନ", "ପ୍ରାସଙ୍ଗିକତା", "କାମର ସଠିକତା"],
    ready: "ପଚାରିଥିବାରୁ ଧନ୍ୟବାଦ।",
    unsure: "ମୋର ଏପର୍ଯ୍ୟନ୍ତ ସନ୍ଦେହ ଅଛି।",
    ask: "ଆପଣ ଆଉ କ’ଣ ଜାଣିବାକୁ ଚାହାନ୍ତି?",
    decide: "ଆପଣ କ’ଣ ପରାମର୍ଶ ଦେବେ?",
    improve: "ଏଭଳି କହି ଦେଖନ୍ତୁ",
    practice: "ଏବେ ଏହା ଅଭ୍ୟାସ କରନ୍ତୁ",
    strength: "ଏହି ଉପାୟ ଆଗକୁ ମଧ୍ୟ ବ୍ୟବହାର କରନ୍ତୁ।",
  },
  ml: {
    labels: ["വ്യക്തത", "വ്യാകരണം", "സഹാനുഭൂതി", "പരിഹാരം", "പ്രസക്തി", "കൃത്യത"],
    ready: "ചോദിച്ചതിന് നന്ദി.",
    unsure: "എനിക്ക് ഇനിയും ഉറപ്പായില്ല.",
    ask: "വേറെ എന്താണ് അറിയേണ്ടത്?",
    decide: "എന്താണ് നിങ്ങളുടെ നിർദേശം?",
    improve: "ഇങ്ങനെ പറയൂ",
    practice: "അടുത്തതായി ഇത് പരിശീലിക്കുക",
    strength: "ഈ രീതി തുടരുക.",
  },
};

const enSales = [
  [/how many|volume|orders|parcels|deliveries/i, /budget|spend|afford|limit|price/i, /basic/i],
  [/how many|volume|orders/i, /worr|concern|budget|afford|hesitat|price|cost/i, /pro/i],
  [/plan|choice|chosen|choose/i, /date|when|start|begin/i, /pro/i],
  [/when|time|how|contact|channel|reach/i, /useful|help|need|guide|information/i, /whatsapp/i],
  [/how many|book|current|confirm/i, /expect|more|additional|likely/i, /basic/i],
  [/difficul|why|problem|struggl|troubl|issue|reason/i, /help|show|demo|assist/i, /print|label/i],
];
const conclusion = [
  /199|12 |twelve/i,
  /399|35 |thirty.five/i,
  /399|first of next/i,
  /friday|4 pm|four/i,
  /20|twenty|more order/i,
  /show|demo|together|batch/i,
];

// A question can come in either order. Preserve the two distinct intents in
// Bengali, even when a transcript mixes Bengali with English plan names.
const orderVolume = /অর্ডার|পার্সেল|ডেলিভারি|orders?|parcels?|deliveries|volume/i;
const budget = /বাজেট|খরচ|দাম|সামর্থ্য|টাকা|ব্যয়|ব্যয়|budget|spend|afford|price|cost/i;
const pro = /প্রো|\bpro\b/i;
const basic = /বেসিক|\bbasic\b/i;
const bnSales = [
  [orderVolume, budget, basic, /১৯৯|একশো? নিরানব্বই|১২|বারো|199|12|twelve/i],
  [
    orderVolume,
    new RegExp(budget.source + "|চিন্তা|সমস্যা|দ্বিধা|আপত্তি|উদ্বেগ|অসুবিধা|worr|concern|hesitat", "i"),
    pro,
    /৩৯৯|তিনশো? নিরানব্বই|৩৫|পঁয়ত্রিশ|পঁয়ত্রিশ|399|35|thirty.five/i,
  ],
  [
    /বেছে|পছন্দ|নির্বাচন|কোন প্ল্যান|choice|chosen|choose/i,
    /কবে|তারিখ|শুরু|চালু|date|when|start|begin/i,
    pro,
    /৩৯৯|আগামী মাস|পরের মাস|399|first of next/i,
  ],
  [
    /কখন|সময়|সময়|যোগাযোগ|কীভাবে|কিভাবে|when|time|contact|channel|reach/i,
    /কী পাঠা|কি পাঠা|সুবিধা হবে|দরকার|তথ্য|নির্দেশিকা|useful|help|need|guide|information/i,
    /হোয়াটসঅ্যাপ|হোয়াটসঅ্যাপ|whatsapp/i,
    /শুক্রবার|৪টা|চারটে|friday|4 pm|four/i,
  ],
  [
    /এখন|এ মাসে|পেয়েছেন|পেয়েছেন|নিশ্চিত|book|current|confirm/i,
    /আর কত|আরও|অতিরিক্ত|আশা|সম্ভাবনা|expect|more|additional|likely/i,
    basic,
    /২০(?![০-৯])|কুড়ি|কুড়ি|বিশটি|20(?!\d)|twenty|more order/i,
  ],
  [
    /অসুবিধা|কেন|সমস্যা|কারণ|difficul|why|problem|struggl|troubl|issue|reason/i,
    /সাহায্য|সহায়তা|সহায়তা|দেখা|ডেমো|help|show|demo|assist/i,
    /ছাপ|লেবেল|প্রিন্ট|print|label/i,
    /দেখা|একসঙ্গে|একসাথে|ব্যাচ|show|demo|together|batch/i,
  ],
];

// The first discovery question selects the customer's reply before grading.
// Keep English loanwords alongside local terms in mixed-language transcripts.
function salesQuestions(lesson: number, first: RegExp, second: RegExp) {
  return [
    new RegExp(enSales[lesson][0].source + "|" + first.source, "i"),
    new RegExp(enSales[lesson][1].source + "|" + second.source, "i"),
  ];
}

function discovery(orders: RegExp, price: RegExp) {
  return salesQuestions(1, orders, price);
}

const discoverySigns: Partial<Record<SpokenLanguage, RegExp[]>> = {
  hinglish: discovery(/ऑर्डर|पार्सल|parcels?/, /बजट|कीमत|खर्च|चिंता|दाम|kharch|keemat|kimat|chinta|daam/),
  hi: discovery(/ऑर्डर|पार्सल/, /बजट|कीमत|क़ीमत|खर्च|चिंता|दाम|महंग|महँग/),
  ta: discovery(/ஆர்டர்|பார்சல்/, /பட்ஜெட்|விலை|செலவ|கவலை|கட்டண/),
  te: discovery(/ఆర్డ|పార్సిల్/, /బడ్జెట్|ధర|ఖర్చ|ఆందోళన|చింత/),
  mr: discovery(/ऑर्डर|पार्सल/, /बजेट|किंमत|खर्च|चिंता|महाग/),
  gu: discovery(/ઑર્ડર|ઓર્ડર|પાર્સલ/, /બજેટ|કિંમત|ખર્ચ|ચિંતા|ભાવ/),
  kn: discovery(/ಆರ್ಡ|ಪಾರ್ಸೆಲ್/, /ಬಜೆಟ್|ಬೆಲೆ|ವೆಚ್ಚ|ಖರ್ಚ|ಚಿಂತೆ/),
  ml: discovery(/ഓർഡ|ഓര്‍ഡ|പാഴ്സൽ/, /ബജറ്റ്|വില|ചെലവ|ആശങ്ക|തുക/),
  pa: discovery(/ਆਰਡਰ|ਪਾਰਸਲ/, /ਬਜਟ|ਕੀਮਤ|ਖ਼?ਰਚ|ਚਿੰਤਾ|ਦਾਮ|ਫ਼ਿਕਰ/),
  od: discovery(/ଅର୍ଡର|ପାର୍ସଲ/, /ବଜେଟ|ଦାମ|ଖର୍ଚ୍ଚ|ଚିନ୍ତା|ମୂଲ୍ୟ/),
};

// Follow-up and cancellation each have two facts that can be requested in either order.
const laterQuestions: Partial<Record<SpokenLanguage, Record<number, RegExp[]>>> = {
  pa: {
    3: salesQuestions(3, /ਕਦੋਂ|ਕਦੋ|ਸਮਾਂ|ਵੇਲੇ|ਸੰਪਰਕ|ਮਾਧਿਅਮ|ਤਰੀਕੇ/, /ਜਾਣਕਾਰੀ|ਭੇਜ|ਫ਼?ਾਇਦਾ|ਮਦਦ|ਲੋੜ|ਕੰਮ ਆ/),
    5: salesQuestions(5, /ਮੁਸ਼ਕਲ|ਮੁਸ਼ਕਲ|ਦਿੱਕਤ|ਔਖ|ਸਮੱਸਿਆ|ਕਿਉਂ|ਕਾਰਨ/, /ਮਦਦ|ਸਹਾਇਤਾ|ਵਿਖਾ|ਦਿਖਾ|ਸਮਝਾ|ਡੈਮੋ/),
  },
  od: {
    3: salesQuestions(3, /କେବେ|ସମୟ|ଯୋଗାଯୋଗ|ମାଧ୍ୟମ/, /ସୂଚନା|ପଠା|ସାହାଯ୍ୟ|ଦରକାର|କାମରେ ଲାଗି/),
    5: salesQuestions(5, /ଅସୁବିଧା|ସମସ୍ୟା|କଷ୍ଟ|କାହିଁକି|କାରଣ/, /ସାହାଯ୍ୟ|ସହାୟତା|ଦେଖା|ବୁଝା|ଡେମୋ/),
  },
};

// The written exercises follow Parthi's shop. Sayan plays the customer
// in the second live milestone, including inflected names in the brief.
function sayanBrief(language: SpokenLanguage, prompt: string) {
  switch (language) {
    case "en": return prompt.replace("Parthi", "Sayan").replace("her schedule", "his schedule");
    case "hi":
    case "hinglish": return prompt.replace("पार्थी", "सायन");
    case "bn": return prompt.replace("পার্থির", "সায়নের").replace("পার্থি", "সায়ন");
    case "ta": return prompt.replace("பார்த்தியின்", "சாயனின்").replace("பார்த்தி", "சாயன்");
    case "te": return prompt.replace("పార్థి", "సాయన్").replace("ఆమెకు", "ఆయనకు");
    case "mr": return prompt.replace("पार्थीं", "सायन यां");
    case "gu": return prompt.replace("પાર્થિ", "સાયન");
    case "kn": return prompt.replace("ಪಾರ್ಥಿ", "ಸಾಯನ್");
    case "ml": return prompt.replace("പാർഥിയുടെ", "സായന്റെ").replace("പാർഥി", "സായൻ");
    case "pa": return prompt.replace("ਪਾਰਥੀ", "ਸਾਯਨ");
    case "od": return prompt.replace("ପାର୍ଥୀ", "ସାୟନ");
  }
}

export function roleScene(path: RolePath) {
  const i = path.lesson;
  const partner = practicePartner(i);
  const language = copy[path.language];
  if (path.skill === "communication") {
    const { goal, stages } = interviews[i];
    return { partner, goal, stages, language, sales: undefined } as const;
  }

  const sales = salesLesson(path.language, i);
  const signs = path.language === "bn" ? bnSales[i] : [...enSales[i], conclusion[i]];
  const questions = (i === 1 ? discoverySigns[path.language] : laterQuestions[path.language]?.[i]) ?? signs;
  const goal = [
    partner === "Sayan" ? sayanBrief(path.language, sales.prompt) : sales.prompt,
    "Basic · ₹199 · " + sales.plans[0],
    "Pro · ₹399 · " + sales.plans[1],
  ].join(" ");
  const opening = partner === "Sayan"
    ? sales.opening.replace("रही हूँ", "रहा हूँ").replace("बांधतेय", "बांधतोय").replace("ಸಿದ್ಧಳಿದ್ದೇನೆ", "ಸಿದ್ಧನಿದ್ದೇನೆ")
    : sales.opening;
  const stages: Stage[] = sales.questions.map(([question], n) => ({
    prompt: opening,
    retry: language.unsure,
    example: question,
    distractor: sales.replies[(sales.answer + 1 + n) % 3][0],
    signs: [questions[n]],
  }));
  stages.push({
    prompt: language.decide,
    retry: language.unsure,
    example: sales.replies[sales.answer][0],
    distractor: sales.replies[(sales.answer + 1) % 3][0],
    signs: [signs[2], signs[3]],
  });
  return { partner, goal, stages, language, sales } as const;
}
export type Scene = ReturnType<typeof roleScene>;
