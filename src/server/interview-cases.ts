import "server-only";
import type { InterviewPath } from "@/lib/roleplay";
import type { SpokenLanguage } from "@/lib/profile";
import { interviewLabels } from "@/lib/interview-copy";

type Questions = [string, string, string, string, string, string];
type Script = Record<"dsa" | "aiml" | "sales", Questions>;

// Two questions per milestone. The same case unfolds across all six lessons.
const scripts: Record<SpokenLanguage, Script> = {
  pa: {
    dsa: [
      "ਜੀ ਆਇਆਂ ਨੂੰ! ਸਾਡੇ ਰੋਜ਼ਾਨਾ ਆਰਡਰਾਂ ਦੀ ਗਿਣਤੀ ਹੈ {list}। {code} ਵਿੱਚ ਤੀਜੇ ਦਿਨ ਲਈ ਕਿਹੜਾ ਇੰਡੈਕਸ ਵਰਤੋਗੇ ਤੇ ਉੱਥੇ ਕਿਹੜਾ ਮੁੱਲ ਮਿਲੇਗਾ?",
      "ਮੰਨ ਲਓ ਦਿਨ ਤਰਤੀਬ ਵਿੱਚ ਨਹੀਂ ਹਨ। ਤੁਸੀਂ {x} ਕਿਵੇਂ ਲੱਭੋਗੇ ਤੇ ਜੇ ਇਹ ਨਾ ਮਿਲੇ ਤਾਂ ਕੀ ਵਾਪਸ ਕਰੋਗੇ?",
      "ਹੁਣ ਗਿਣਤੀਆਂ ਫਿਰ ਤਰਤੀਬ ਵਿੱਚ ਹਨ। ਪਹਿਲੀ ਸੂਚੀ ਵਿੱਚ ਬਾਈਨਰੀ ਸਰਚ ਨਾਲ {x} ਲੱਭਣ ਦੇ ਕਦਮ ਸਮਝਾਓ।",
      "ਸਾਨੂੰ ਰੋਜ਼ਾਨਾ ਵਿਕਰੀ ਦਾ ਡੈਸ਼ਬੋਰਡ ਚਾਹੀਦਾ ਹੈ। ਹਰ ਦਿਨ ਤੱਕ ਦਾ ਕੁੱਲ ਜੋੜ ਕਿਵੇਂ ਕੱਢੋਗੇ? ਉਨ੍ਹਾਂ ਚਾਰ ਦਿਨਾਂ ਲਈ ਇਹ ਜੋੜ ਕੀ ਹੋਣਗੇ?",
      "ਇਨ੍ਹਾਂ ਜੋੜਾਂ ਮੁਤਾਬਕ ਦੂਜੇ ਤੇ ਤੀਜੇ ਦਿਨ ਮਿਲਾ ਕੇ ਕਿੰਨੇ ਆਰਡਰ ਆਏ? ਦੱਸੋ ਤੁਸੀਂ ਕਿਹੜੇ ਜੋੜ ਵਰਤੇ।",
      "ਹੁਣ ਅਸੀਂ ਦੋ ਦਿਨਾਂ ਦਾ ਜੋੜ ਵੇਖਣਾ ਹੈ। ਦੋ ਦਿਨਾਂ ਦੀ ਵਿੰਡੋ ਨੂੰ ਇੱਕ ਦਿਨ ਅੱਗੇ ਕਿਵੇਂ ਖਿਸਕਾਓਗੇ ਤੇ ਨਵਾਂ ਜੋੜ ਕੀ ਹੋਵੇਗਾ?",
    ],
    aiml: [
      "ਜੀ ਆਇਆਂ ਨੂੰ! ਅਸੀਂ Python ਵਿੱਚ ਮਾਡਲ ਬਣਾ ਰਹੇ ਹਾਂ ਜੋ ਪਾਰਸਲ ਭੇਜਣ ਤੋਂ ਪਹਿਲਾਂ ਦੇਰੀ ਦਾ ਅੰਦਾਜ਼ਾ ਲਾਵੇ। ਤੁਹਾਡਾ ਟੀਚਾ ਕੀ ਹੈ ਤੇ ਕਿਹੜੀ ਜਾਣਕਾਰੀ ਮਾਡਲ ਨੂੰ ਨਹੀਂ ਦੇਵੋਗੇ?",
      "ਡਿਲਿਵਰੀ ਦੇ ਅੰਕੜਿਆਂ ਨੂੰ ਸਿਖਲਾਈ ਤੇ ਜਾਂਚ ਲਈ ਕਿਵੇਂ ਵੰਡੋਗੇ? ਇਹ ਦੋਵੇਂ ਹਿੱਸੇ ਵੱਖਰੇ ਕਿਉਂ ਰੱਖੋਗੇ?",
      "ਮਾਡਲ ਦੇ ਕੁੱਲ {total} ਅੰਦਾਜ਼ਿਆਂ ਵਿੱਚੋਂ {right} ਸਹੀ ਸਨ। ਐਕਿਊਰੇਸੀ ਕੱਢੋ ਤੇ ਸਾਡੀ ਟੀਮ ਨੂੰ ਇਸ ਦਾ ਮਤਲਬ ਸਮਝਾਓ।",
      "ਗਾਹਕ ਨੂੰ ਦੇਰੀ ਦੀ ਸੂਚਨਾ ਮਿਲੀ ਪਰ ਪਾਰਸਲ ਸਮੇਂ ਸਿਰ ਪਹੁੰਚ ਗਿਆ। ਇਹ ਕਿਹੜੀ ਗਲਤੀ ਹੈ ਤੇ ਇਸ ਨਾਲ ਕੀ ਫ਼ਰਕ ਪੈਂਦਾ ਹੈ?",
      "ਅਸੀਂ {alerts} ਸੂਚਨਾਵਾਂ ਭੇਜੀਆਂ ਤੇ {hits} ਸਹੀ ਸਨ। ਸਾਡੀ ਪ੍ਰਿਸੀਜ਼ਨ ਕਿੰਨੀ ਹੈ? ਗਾਹਕ ਨੂੰ ਇਹ ਕਿਵੇਂ ਸਮਝਾਓਗੇ?",
      "ਅਸਲ ਵਿੱਚ {late} ਡਿਲਿਵਰੀਆਂ ਲੇਟ ਸਨ ਤੇ ਅਸੀਂ {hits} ਨੂੰ ਪਛਾਣਿਆ। ਰੀਕਾਲ ਕੱਢੋ। ਸਾਡੇ ਲਈ ਰੀਕਾਲ ਪ੍ਰਿਸੀਜ਼ਨ ਨਾਲੋਂ ਵੱਧ ਜ਼ਰੂਰੀ ਕਿਉਂ ਹੋ ਸਕਦੀ ਹੈ?",
    ],
    sales: [
      "ਜੀ ਆਇਆਂ ਨੂੰ! ਇੱਕ ਦੁਕਾਨਦਾਰ ਆਨਲਾਈਨ ਆਰਡਰ ਲੈਣਾ ਚਾਹੁੰਦਾ ਹੈ। ਪਲਾਨ ਦੱਸਣ ਤੋਂ ਪਹਿਲਾਂ ਉਸ ਦੀ ਲੋੜ ਤੇ ਬਜਟ ਸਮਝਣ ਲਈ ਕੀ ਪੁੱਛੋਗੇ?",
      "ਉਨ੍ਹਾਂ ਨੂੰ {small} ਆਰਡਰਾਂ ਦੀ ਉਮੀਦ ਹੈ। Basic ਵਿੱਚ ਮਹੀਨੇ ਦੇ 199 ਰੁਪਏ ਵਿੱਚ 20 ਆਰਡਰ ਮਿਲਦੇ ਹਨ, ਪਰ ਉਨ੍ਹਾਂ ਨੂੰ ਇਹ ਮਹਿੰਗਾ ਲੱਗਦਾ ਹੈ। ਕੀ ਕਹੋਗੇ?",
      "ਉਹ ਸੋਮਵਾਰ ਤੋਂ Basic ਲੈਣਾ ਚਾਹੁੰਦੇ ਹਨ। ਗੱਲ ਪੱਕੀ ਕਰਕੇ ਅਗਲੇ ਕਦਮ ਲਈ ਸਹਿਮਤੀ ਕਿਵੇਂ ਲਵੋਗੇ?",
      "ਫ਼ੋਨ ਆਉਣ ਨਾਲ ਉਨ੍ਹਾਂ ਦੇ ਕੰਮ ਵਿੱਚ ਰੁਕਾਵਟ ਪੈਂਦੀ ਹੈ। ਮਦਦ ਲਈ ਮੁੜ ਸੰਪਰਕ ਕਰਨ ਦੀ ਇਜਾਜ਼ਤ ਮੰਗੋ ਤੇ ਤਰੀਕਾ ਅਤੇ ਸਮਾਂ ਤੈਅ ਕਰੋ।",
      "ਤਿਉਹਾਰ ਤੋਂ ਪਹਿਲਾਂ ਉਨ੍ਹਾਂ ਨੂੰ {orders} ਆਰਡਰਾਂ ਦੀ ਉਮੀਦ ਹੈ। Pro ਵਿੱਚ 399 ਰੁਪਏ ਦੇ 60 ਆਰਡਰ ਮਿਲਦੇ ਹਨ। ਕਿਹੜਾ ਪਲਾਨ ਸੁਝਾਓਗੇ ਤੇ ਕਿਉਂ?",
      "ਲੇਬਲ ਪ੍ਰਿੰਟ ਕਰਨ ਵਿੱਚ ਅਜੇ ਵੀ ਔਖ ਆ ਰਹੀ ਹੈ ਤੇ ਉਹ ਪਲਾਨ ਬੰਦ ਕਰਨਾ ਚਾਹੁੰਦੇ ਹਨ। ਪਲਾਨ ਜਾਰੀ ਰੱਖਣ ਦਾ ਦਬਾਅ ਪਾਏ ਬਿਨਾਂ ਕਿਵੇਂ ਮਦਦ ਕਰੋਗੇ?",
    ],
  },
  od: {
    dsa: [
      "ସ୍ୱାଗତ! ଆମ ଦୈନିକ ଅର୍ଡର ସଂଖ୍ୟା ହେଲା {list}। {code} ରେ ତୃତୀୟ ଦିନ ପାଇଁ କେଉଁ ଇଣ୍ଡେକ୍ସ ବ୍ୟବହାର କରିବେ ଓ ସେଠାରେ କେତେ ମିଳିବ?",
      "ଧରନ୍ତୁ ଦିନଗୁଡ଼ିକ କ୍ରମରେ ନାହିଁ। ଆପଣ {x} କୁ କେମିତି ଖୋଜିବେ ଓ ନ ମିଳିଲେ କ’ଣ ଫେରାଇବେ?",
      "ସଂଖ୍ୟାଗୁଡ଼ିକ ପୁଣି କ୍ରମରେ ଅଛି। ମୂଳ ତାଲିକାରେ ବାଇନାରି ସର୍ଚ୍ଚ ଦ୍ୱାରା {x} କୁ କେମିତି ଖୋଜିବେ ବୁଝାନ୍ତୁ।",
      "ଦୈନିକ ବିକ୍ରି ପାଇଁ ଏକ ଡ୍ୟାଶବୋର୍ଡ ଦରକାର। ପ୍ରତି ଦିନ ପର୍ଯ୍ୟନ୍ତ ମୋଟ ଯୋଗଫଳ କେମିତି ବାହାର କରିବେ? ସେହି ଚାରି ଦିନର ଯୋଗଫଳ କେତେ ହେବ?",
      "ସେହି ଯୋଗଫଳରୁ କୁହନ୍ତୁ, ଦ୍ୱିତୀୟ ଓ ତୃତୀୟ ଦିନ ମିଶି କେତେ ଅର୍ଡର ଆସିଲା? କେଉଁ ଯୋଗଫଳ ବ୍ୟବହାର କଲେ ବୁଝାନ୍ତୁ।",
      "ଆମେ ଏକାଥରେ ଦୁଇ ଦିନର ହିସାବ ଦେଖିବାକୁ ଚାହୁଁଛୁ। ଏହି ୱିଣ୍ଡୋକୁ ଦିନେ ଆଗକୁ କେମିତି ଘୁଞ୍ଚାଇବେ ଓ ନୂଆ ଯୋଗଫଳ କେତେ ହେବ?",
    ],
    aiml: [
      "ସ୍ୱାଗତ! ପାର୍ସଲ ପଠାଇବା ଆଗରୁ ଡେରି ହେବ କି ନାହିଁ ଜାଣିବାକୁ ଆମେ Python ରେ ଏକ ମଡେଲ୍ ତିଆରି କରୁଛୁ। ଆପଣଙ୍କ ଲକ୍ଷ୍ୟ କ’ଣ ଓ କେଉଁ ତଥ୍ୟ ବାଦ୍ ଦେବେ?",
      "ତାଲିମ ଓ ପରୀକ୍ଷା ପାଇଁ ଡେଲିଭରି ତଥ୍ୟ କେମିତି ଭାଗ କରିବେ? ଦୁଇ ଭାଗ ଅଲଗା ରଖିବା କାହିଁକି ଜରୁରୀ?",
      "ମଡେଲ୍‌ର {total}ଟି ଅନୁମାନ ମଧ୍ୟରୁ {right}ଟି ଠିକ୍ ଥିଲା। ଆକ୍ୟୁରେସି ହିସାବ କରି ଆମ ଦଳକୁ ତା’ର ଅର୍ଥ ବୁଝାନ୍ତୁ।",
      "ଗ୍ରାହକଙ୍କୁ ଡେରି ହେବ ବୋଲି ଖବର ମିଳିଲା, ହେଲେ ପାର୍ସଲ ଠିକ୍ ସମୟରେ ପହଞ୍ଚିଲା। ଏହା କେଉଁ ପ୍ରକାର ଭୁଲ୍ ଓ ଏଥିରେ କ’ଣ ଅସୁବିଧା ହୁଏ?",
      "ଆମେ {alerts}ଟି ସୂଚନା ପଠାଇଲୁ ଓ {hits}ଟି ଠିକ୍ ଥିଲା। ଆମର ପ୍ରିସିଜନ୍ କେତେ? ଗ୍ରାହକଙ୍କୁ ଏହା କେମିତି ବୁଝାଇବେ?",
      "ପ୍ରକୃତରେ {late}ଟି ଡେଲିଭରି ଡେରିରେ ହେଲା ଓ ଆମେ {hits}ଟି ଚିହ୍ନିଲୁ। ରିକଲ୍ ହିସାବ କରନ୍ତୁ। ଆମ ପାଇଁ ପ୍ରିସିଜନ୍ ଅପେକ୍ଷା ରିକଲ୍ କାହିଁକି ଅଧିକ ଜରୁରୀ ହୋଇପାରେ?",
    ],
    sales: [
      "ସ୍ୱାଗତ! ଜଣେ ଦୋକାନୀ ଅନଲାଇନରେ ଅର୍ଡର ନେବାକୁ ଚାହୁଁଛନ୍ତି। ପ୍ଲାନ୍ ସୁପାରିସ କରିବା ଆଗରୁ ତାଙ୍କ ଆବଶ୍ୟକତା ଓ ବଜେଟ୍ ବୁଝିବାକୁ କ’ଣ ପଚାରିବେ?",
      "ସେ {small}ଟି ଅର୍ଡର ଆଶା କରୁଛନ୍ତି। Basic ରେ ମାସକୁ ୧୯୯ ଟଙ୍କାରେ ୨୦ଟି ଅର୍ଡର ମିଳେ, ହେଲେ ତାଙ୍କୁ ଦାମ୍ ଅଧିକ ଲାଗୁଛି। କ’ଣ କହିବେ?",
      "ସେ ସୋମବାରରୁ Basic ନେବାକୁ ବାଛିଲେ। କଥା ପକ୍କା କରି ପରବର୍ତ୍ତୀ ପଦକ୍ଷେପ ପାଇଁ କେମିତି ସମ୍ମତି ନେବେ?",
      "ଫୋନ୍ ଆସିଲେ ତାଙ୍କ କାମରେ ବାଧା ପଡ଼େ। ସାହାଯ୍ୟ ପାଇଁ ପୁଣି ଯୋଗାଯୋଗ କରିବାକୁ ଅନୁମତି ମାଗନ୍ତୁ ଓ ମାଧ୍ୟମ ସହ ସମୟ ଠିକ୍ କରନ୍ତୁ।",
      "ପର୍ବ ଆଗରୁ ସେ {orders}ଟି ଅର୍ଡର ଆଶା କରୁଛନ୍ତି। Pro ରେ ୩୯୯ ଟଙ୍କାରେ ୬୦ଟି ଅର୍ଡର ମିଳେ। କେଉଁ ପ୍ଲାନ୍ ସୁପାରିସ କରିବେ ଓ କାହିଁକି?",
      "ଲେବଲ୍ ପ୍ରିଣ୍ଟ କରିବାରେ ଏବେ ବି ଅସୁବିଧା ହେଉଛି ଓ ସେ ପ୍ଲାନ୍ ବନ୍ଦ କରିବାକୁ ଚାହାନ୍ତି। ରହିବାକୁ ଚାପ ନ ଦେଇ କେମିତି ସାହାଯ୍ୟ କରିବେ?",
    ],
  },
  en: {
    dsa: [
      "Welcome! Our daily order counts are {list}. In {code}, which index gives you day three, and what value would you read?",
      "Imagine the days arrive out of order. How would you scan for {x}, and what would you return if it never appears?",
      "The counts are sorted again. Talk me through how binary search would find {x} in that original list.",
      "We need a dashboard for daily sales. How would you build running totals, and what would they be for those four days?",
      "Using those totals, how many orders came in on days two and three combined? Explain which totals you used.",
      "We want a rolling two-day view. How would you move that window forward by a day, and what would the new total be?",
    ],
    aiml: [
      "Welcome! We're building a Python model to predict late deliveries before dispatch. What is your target, and which field would you exclude?",
      "How would you split our deliveries for training and testing? Why keep those two sets separate?",
      "The model got {right} of {total} predictions right. Calculate accuracy and explain what it tells our operations team.",
      "A customer received a delay alert, but their parcel arrived on time. What kind of error is this, and why does it matter?",
      "We sent {alerts} alerts and {hits} were correct. What's our precision, and how would you explain that to a customer?",
      "In reality, {late} deliveries were late and we caught {hits}. Calculate recall. Why might we care about recall more than precision?",
    ],
    sales: [
      "Welcome! A shop owner wants to take orders online. What would you ask to understand their needs and budget before suggesting a plan?",
      "They expect {small} orders. Basic covers 20 for 199 rupees a month, but that sounds costly to them. How would you respond?",
      "They choose Basic starting Monday. Show me how you would confirm the deal and agree on the next step.",
      "They find phone calls disruptive. Ask permission for a useful follow-up and agree on a channel and time.",
      "Before a festival they expect {orders} orders. Pro covers 60 for 399 rupees. Which plan would you recommend and why?",
      "They're still struggling to print labels and want to cancel. How would you help without pressuring them to stay?",
    ],
  },
  hinglish: {
    dsa: [
      "Welcome! Daily orders हैं {list}। {code} में तीसरे दिन का index और उसकी value क्या होगी?",
      "अगर list sorted न हो तो {x} कैसे scan करेंगे? न मिले तो क्या return करेंगे?",
      "अब counts sorted हैं। Original list में binary search से {x} कैसे मिलेगा? Steps बताइए।",
      "Dashboard के लिए running totals कैसे बनाएँगे? चारों दिनों के totals बताइए।",
      "उन totals से day two और three का sum निकालिए। कौन से totals इस्तेमाल किए?",
      "इस two-day window को एक दिन आगे कैसे slide करेंगे? नया total क्या होगा?",
    ],
    aiml: [
      "Welcome! Python में dispatch से पहले late delivery predict करनी है। Target क्या होगा और कौन सा field हटाएँगे?",
      "Training और testing data कैसे split करेंगे? दोनों अलग रखना क्यों ज़रूरी है?",
      "{total} में से {right} predictions सही हैं। Accuracy कितनी है और team को इससे क्या पता चलेगा?",
      "Delay alert के बाद भी parcel time पर पहुँचा। ये कौन सी error है और इसका क्या असर होगा?",
      "{alerts} alerts में से {hits} सही निकले। Precision कितनी है? Customer को कैसे समझाएँगे?",
      "{late} deliveries late थीं और हमने {hits} पकड़ीं। Recall कितना है और कब ये precision से ज़्यादा ज़रूरी होगा?",
    ],
    sales: [
      "Welcome! Shop owner online orders लेना चाहते हैं। उनकी needs और budget जानने के लिए क्या पूछेंगे?",
      "उन्हें {small} orders की उम्मीद है। Basic में 20 orders के लिए 199 रुपये महीना ज़्यादा लग रहा है। क्या कहेंगे?",
      "उन्होंने Monday से Basic चुना है। Deal कैसे confirm करेंगे और next step क्या होगा?",
      "Calls से उनका काम रुकता है। Follow-up की permission, time और channel कैसे तय करेंगे?",
      "Festival में {orders} orders की उम्मीद है। Pro में 399 रुपये में 60 orders हैं। कौन सा plan क्यों suggest करेंगे?",
      "Labels print नहीं हो रहे, इसलिए वो cancel करना चाहते हैं। बिना pressure डाले कैसे help करेंगे?",
    ],
  },
  hi: {
    dsa: [
      "स्वागत है! रोज़ के ऑर्डर हैं {list}। {code} में तीसरे दिन का इंडेक्स और उस पर रखा मान क्या है?",
      "सूची क्रम में न हो तो {x} को एक-एक करके कैसे खोजेंगे? न मिलने पर क्या लौटाएँगे?",
      "अब संख्याएँ क्रम में हैं। मूल सूची में बाइनरी सर्च से {x} खोजने के चरण बताइए।",
      "हर दिन तक का कुल कैसे निकालेंगे? चारों दिनों के ये कुल बताइए।",
      "दूसरे और तीसरे दिन का जोड़ निकालिए। इसके लिए आपने किन कुलों का इस्तेमाल किया?",
      "दो दिन की विंडो एक दिन आगे कैसे बढ़ाएँगे? नया कुल कितना होगा?",
    ],
    aiml: [
      "स्वागत है! Python में सामान भेजने से पहले देरी का अनुमान लगाना है। लक्ष्य क्या होगा और कौन सा फ़ील्ड हटाएँगे?",
      "डेटा को प्रशिक्षण और जाँच के लिए कैसे बाँटेंगे? दोनों हिस्से अलग क्यों रखेंगे?",
      "{total} में से {right} अनुमान सही हैं। सटीकता कितनी है और यह टीम को क्या बताती है?",
      "देरी की चेतावनी के बाद भी पार्सल समय पर आया। यह कैसी गलती है और इसका क्या असर होगा?",
      "{alerts} चेतावनियों में {hits} सही थीं। प्रिसिज़न कितनी है और इसे ग्राहक को कैसे समझाएँगे?",
      "{late} डिलीवरी देर से हुईं और हमने {hits} पहचानीं। रिकॉल कितना है और यह प्रिसिज़न से ज़्यादा ज़रूरी कब होगा?",
    ],
    sales: [
      "स्वागत है! दुकानदार ऑनलाइन ऑर्डर लेना चाहते हैं। ज़रूरत और बजट जानने के लिए क्या पूछेंगे?",
      "उन्हें {small} ऑर्डर की उम्मीद है। बेसिक में 20 ऑर्डर के लिए 199 रुपये महीना महँगा लगता है। आप क्या कहेंगे?",
      "उन्होंने सोमवार से बेसिक चुना है। सौदा और अगला कदम कैसे तय करेंगे?",
      "फ़ोन से उनके काम में बाधा आती है। दोबारा बातचीत के लिए अनुमति, समय और ज़रिया कैसे तय करेंगे?",
      "त्योहार पर {orders} ऑर्डर की उम्मीद है। प्रो में 399 रुपये में 60 ऑर्डर हैं। कौन सा प्लान सुझाएँगे और क्यों?",
      "लेबल छापने में दिक्कत के कारण वे प्लान छोड़ना चाहते हैं। बिना दबाव डाले कैसे मदद करेंगे?",
    ],
  },
  bn: {
    dsa: [
      "স্বাগতম! প্রতিদিনের অর্ডার সংখ্যা {list}। {code} দিয়ে তৃতীয় দিনের জন্য কোন ইনডেক্স দেখবেন আর কী মান পাবেন?",
      "তালিকা সাজানো না থাকলে একে একে {x} কীভাবে খুঁজবেন? না পেলে কী ফেরত দেবেন?",
      "আবার সংখ্যাগুলো সাজানো আছে। মূল তালিকায় বাইনারি সার্চ দিয়ে {x} খোঁজার ধাপগুলো বলুন।",
      "প্রতিদিন পর্যন্ত মোট অর্ডারের হিসাব কীভাবে রাখবেন? চার দিনের ক্রমপুঞ্জিত মোটগুলো বলুন।",
      "দ্বিতীয় আর তৃতীয় দিন মিলিয়ে কত অর্ডার হয়েছিল? কোন দুটো মোট ব্যবহার করলেন?",
      "দুদিনের উইন্ডোটা এক দিন এগোলে কীভাবে হিসাব বদলাবেন? নতুন মোট কত হবে?",
    ],
    aiml: [
      "স্বাগতম! Python দিয়ে পণ্য পাঠানোর আগেই দেরির পূর্বাভাস দিতে চাই। টার্গেট কী হবে আর কোন তথ্য বাদ দেবেন?",
      "ট্রেনিং আর টেস্টের জন্য ডেটা কীভাবে ভাগ করবেন? দুটো আলাদা রাখবেন কেন?",
      "{total}টি পূর্বাভাসের মধ্যে {right}টি ঠিক। অ্যাকিউরেসি কত আর এটা থেকে দল কী বুঝবে?",
      "দেরির সতর্কতা পেলেও পার্সেল সময়ে এসেছে। এটা কী ধরনের ভুল আর এর প্রভাব কী?",
      "{alerts}টি সতর্কতার মধ্যে {hits}টি ঠিক। প্রিসিশন কত আর গ্রাহককে কীভাবে বোঝাবেন?",
      "{late}টি ডেলিভারি দেরিতে হয়েছে, আমরা {hits}টি ধরেছি। রিকল কত আর কখন এটা প্রিসিশনের চেয়ে বেশি জরুরি?",
    ],
    sales: [
      "স্বাগতম! দোকানদার অনলাইনে অর্ডার নিতে চান। প্রয়োজন আর বাজেট বুঝতে কী জানতে চাইবেন?",
      "উনি {small}টি অর্ডার আশা করছেন। বেসিকে ২০টি অর্ডারের জন্য মাসে ১৯৯ টাকা বেশি মনে হচ্ছে। কী বলবেন?",
      "উনি সোমবার থেকে বেসিক নেবেন। কীভাবে চুক্তি নিশ্চিত করবেন আর পরের পদক্ষেপ ঠিক করবেন?",
      "ফোন করলে ওঁর কাজে অসুবিধা হয়। কীভাবে আবার যোগাযোগের অনুমতি নেবেন এবং সময় আর মাধ্যম ঠিক করবেন?",
      "উৎসবে {orders}টি অর্ডার আসতে পারে। ৩৯৯ টাকার প্রোতে ৬০টি অর্ডার হয়। কোন প্ল্যানের পরামর্শ দেবেন আর কেন?",
      "লেবেল ছাপতে সমস্যা হচ্ছে বলে উনি প্ল্যান ছাড়তে চান। চাপ না দিয়ে কীভাবে সাহায্য করবেন?",
    ],
  },
  ta: {
    dsa: [
      "வரவேற்கிறேன்! தினசரி ஆர்டர்கள் {list}. {code} இல் மூன்றாவது நாளின் இன்டெக்ஸும் மதிப்பும் என்ன?",
      "பட்டியல் வரிசையில் இல்லையென்றால் {x} ஐ ஒவ்வொன்றாகத் தேடுவது எப்படி? கிடைக்காவிட்டால் என்ன தருவீர்கள்?",
      "இப்போது எண்கள் வரிசையில் உள்ளன. முதலில் சொன்ன பட்டியலில் பைனரி சர்ச் மூலம் {x} ஐத் தேடும் படிகளைச் சொல்லுங்கள்.",
      "ஒவ்வொரு நாள் வரையிலான மொத்தத்தை எப்படிக் கணக்கிடுவீர்கள்? நான்கு மொத்தங்களையும் சொல்லுங்கள்.",
      "இரண்டாம், மூன்றாம் நாட்களின் மொத்த ஆர்டர்கள் எத்தனை? எந்த இரு மொத்தங்களைப் பயன்படுத்தினீர்கள்?",
      "இரண்டு நாள் விண்டோவை ஒரு நாள் நகர்த்துவது எப்படி? புதிய மொத்தம் என்ன?",
    ],
    aiml: [
      "வரவேற்கிறேன்! Python மூலம் அனுப்பும் முன்பே தாமதத்தைக் கணிக்க வேண்டும். இலக்கு என்ன? எந்தத் தகவலை நீக்குவீர்கள்?",
      "பயிற்சிக்கும் சோதனைக்கும் தரவை எப்படிப் பிரிப்பீர்கள்? ஏன் தனியாக வைக்க வேண்டும்?",
      "{total} கணிப்புகளில் {right} சரி. அக்யூரசி எவ்வளவு? குழுவுக்கு இது என்ன தெரிவிக்கிறது?",
      "தாமத எச்சரிக்கை வந்தும் பார்சல் நேரத்தில் வந்தது. இது என்ன பிழை? இதன் விளைவு என்ன?",
      "{alerts} எச்சரிக்கைகளில் {hits} சரி. பிரிசிஷன் என்ன? வாடிக்கையாளருக்கு எப்படி விளக்குவீர்கள்?",
      "{late} டெலிவரிகள் தாமதமாகின. அதில் {hits} கண்டறிந்தோம். ரீகால் என்ன? அது எப்போது பிரிசிஷனை விட முக்கியம்?",
    ],
    sales: [
      "வரவேற்கிறேன்! கடைக்காரர் ஆன்லைனில் ஆர்டர்கள் பெற விரும்புகிறார். தேவையும் செலவுத் திட்டமும் அறிய என்ன கேட்பீர்கள்?",
      "{small} ஆர்டர்கள் எதிர்பார்க்கிறார். பேசிக்கில் 20 ஆர்டர்களுக்கு மாதம் 199 ரூபாய் அதிகமாகத் தெரிகிறது. என்ன சொல்வீர்கள்?",
      "திங்கள் முதல் பேசிக் திட்டத்தைத் தேர்வு செய்துள்ளார். விற்பனையையும் அடுத்த படியையும் எப்படி உறுதி செய்வீர்கள்?",
      "தொலைபேசி அழைப்புகள் இடையூறாக உள்ளன. மீண்டும் தொடர்புகொள்ள அனுமதி, நேரம், வழி எப்படி முடிவு செய்வீர்கள்?",
      "பண்டிகைக்கு {orders} ஆர்டர்கள் எதிர்பார்க்கிறார். புரோவில் 399 ரூபாய்க்கு 60 ஆர்டர்கள். எந்தத் திட்டத்தை ஏன் பரிந்துரைப்பீர்கள்?",
      "லேபிள் அச்சிட முடியாததால் ரத்து செய்ய விரும்புகிறார். வற்புறுத்தாமல் எப்படி உதவுவீர்கள்?",
    ],
  },
  te: {
    dsa: [
      "స్వాగతం! రోజువారీ ఆర్డర్లు {list}. {code}లో మూడవ రోజు ఇండెక్స్, దాని విలువ ఏమిటి?",
      "జాబితా క్రమంలో లేకపోతే {x}ని వరుసగా ఎలా వెతుకుతారు? దొరక్కపోతే ఏం ఇస్తారు?",
      "ఇప్పుడు సంఖ్యలు క్రమంలో ఉన్నాయి. మొదటి జాబితాలో బైనరీ సెర్చ్‌తో {x}ని వెతికే దశలు చెప్పండి.",
      "ప్రతి రోజు వరకు మొత్తం ఎలా లెక్కిస్తారు? నాలుగు రోజుల మొత్తాలు చెప్పండి.",
      "రెండు, మూడు రోజుల ఆర్డర్ల మొత్తం ఎంత? ఏ రెండు మొత్తాలు వాడారు?",
      "రెండు రోజుల విండోను ఒక రోజు ముందుకు ఎలా జరుపుతారు? కొత్త మొత్తం ఎంత?",
    ],
    aiml: [
      "స్వాగతం! పంపే ముందే Pythonతో ఆలస్యాన్ని అంచనా వేయాలి. టార్గెట్ ఏమిటి, ఏ సమాచారాన్ని తీసేస్తారు?",
      "శిక్షణ, పరీక్ష కోసం డేటాను ఎలా విభజిస్తారు? వేరుగా ఎందుకు ఉంచాలి?",
      "{total} అంచనాల్లో {right} సరైనవి. అక్యురసీ ఎంత? దానివల్ల బృందానికి ఏం తెలుస్తుంది?",
      "ఆలస్యమని హెచ్చరిక వచ్చినా పార్సెల్ సమయానికి వచ్చింది. ఇది ఏ రకమైన పొరపాటు? ప్రభావం ఏమిటి?",
      "{alerts} హెచ్చరికల్లో {hits} సరైనవి. ప్రెసిషన్ ఎంత? కస్టమర్‌కు ఎలా వివరిస్తారు?",
      "{late} డెలివరీలు ఆలస్యమయ్యాయి. మనం {hits} గుర్తించాం. రీకాల్ ఎంత? అది ప్రెసిషన్ కంటే ఎప్పుడు ముఖ్యం?",
    ],
    sales: [
      "స్వాగతం! దుకాణదారు ఆన్‌లైన్ ఆర్డర్లు తీసుకోవాలనుకుంటున్నారు. అవసరం, బడ్జెట్ తెలుసుకోవడానికి ఏం అడుగుతారు?",
      "{small} ఆర్డర్లు ఆశిస్తున్నారు. బేసిక్‌లో 20 ఆర్డర్లకు నెలకు 199 రూపాయలు ఎక్కువ అంటున్నారు. ఏమి చెబుతారు?",
      "సోమవారం నుంచి బేసిక్ ఎంచుకున్నారు. అమ్మకాన్ని, తదుపరి చర్యను ఎలా ఖరారు చేస్తారు?",
      "ఫోన్ కాల్స్ పనికి ఆటంకం. మళ్లీ సంప్రదించడానికి అనుమతి, సమయం, మార్గం ఎలా నిర్ణయిస్తారు?",
      "పండుగకు {orders} ఆర్డర్లు ఆశిస్తున్నారు. ప్రోలో 399 రూపాయలకు 60 ఆర్డర్లు. ఏ ప్లాన్ ఎందుకు సూచిస్తారు?",
      "లేబుళ్లు ముద్రించలేక రద్దు చేయాలనుకుంటున్నారు. ఒత్తిడి లేకుండా ఎలా సహాయం చేస్తారు?",
    ],
  },
  mr: {
    dsa: [
      "स्वागत आहे! रोजच्या ऑर्डर आहेत {list}. {code} मध्ये तिसऱ्या दिवसाचा इंडेक्स आणि त्याचे मूल्य काय?",
      "यादी क्रमाने नसेल तर {x} एकेक करून कसा शोधाल? न सापडल्यास काय परत कराल?",
      "आता संख्या क्रमाने आहेत. मूळ यादीत बायनरी सर्चने {x} शोधण्याच्या पायऱ्या सांगा.",
      "प्रत्येक दिवसापर्यंतची बेरीज कशी कराल? चारही बेरजा सांगा.",
      "दुसऱ्या आणि तिसऱ्या दिवशी मिळून किती ऑर्डर आल्या? कोणत्या दोन बेरजा वापरल्या?",
      "दोन दिवसांची विंडो एक दिवस पुढे कशी सरकवाल? नवीन बेरीज किती?",
    ],
    aiml: [
      "स्वागत आहे! पाठवण्यापूर्वीच Python मध्ये उशिराचा अंदाज घ्यायचा आहे. लक्ष्य काय असेल आणि कोणती माहिती वगळाल?",
      "प्रशिक्षण आणि चाचणीसाठी डेटा कसा विभागाल? दोन्ही संच वेगळे का ठेवाल?",
      "{total} पैकी {right} अंदाज बरोबर आहेत. अचूकता किती आणि यातून टीमला काय समजते?",
      "उशिराचा इशारा देऊनही पार्सल वेळेवर आले. ही कोणती चूक आणि तिचा परिणाम काय?",
      "{alerts} इशाऱ्यांपैकी {hits} बरोबर होते. प्रिसिजन किती आणि ग्राहकाला कसे समजवाल?",
      "{late} डिलिव्हरी उशिरा झाल्या. आपण {hits} ओळखल्या. रिकॉल किती आणि तो प्रिसिजनपेक्षा कधी महत्त्वाचा?",
    ],
    sales: [
      "स्वागत आहे! दुकानदाराला ऑनलाइन ऑर्डर घ्यायच्या आहेत. गरज आणि बजेट समजण्यासाठी काय विचाराल?",
      "त्यांना {small} ऑर्डर अपेक्षित आहेत. बेसिकमध्ये 20 ऑर्डरसाठी दरमहा 199 रुपये महाग वाटतात. काय सांगाल?",
      "त्यांनी सोमवारपासून बेसिक निवडला आहे. विक्री आणि पुढचे पाऊल कसे निश्चित कराल?",
      "फोनमुळे त्यांच्या कामात व्यत्यय येतो. पुन्हा संपर्कासाठी परवानगी, वेळ आणि माध्यम कसे ठरवाल?",
      "सणात {orders} ऑर्डर अपेक्षित आहेत. प्रोमध्ये 399 रुपयांत 60 ऑर्डर आहेत. कोणता प्लॅन का सुचवाल?",
      "लेबल छापता येत नसल्याने त्यांना प्लॅन रद्द करायचा आहे. दबाव न आणता कशी मदत कराल?",
    ],
  },
  gu: {
    dsa: [
      "સ્વાગત છે! રોજના ઓર્ડર {list} છે. {code}માં ત્રીજા દિવસનો ઇન્ડેક્સ અને મૂલ્ય શું છે?",
      "યાદી ક્રમમાં ન હોય તો {x} એક પછી એક કેવી રીતે શોધશો? ન મળે તો શું આપશો?",
      "હવે સંખ્યાઓ ક્રમમાં છે. મૂળ યાદીમાં બાઇનરી સર્ચથી {x} શોધવાના પગલાં જણાવો.",
      "દરેક દિવસ સુધીનો સરવાળો કેવી રીતે કરશો? ચારેય સરવાળા જણાવો.",
      "બીજા અને ત્રીજા દિવસે મળીને કેટલા ઓર્ડર આવ્યા? કયા બે સરવાળા વાપર્યા?",
      "બે દિવસની વિન્ડોને એક દિવસ આગળ કેવી રીતે ખસેડશો? નવો સરવાળો કેટલો?",
    ],
    aiml: [
      "સ્વાગત છે! મોકલતાં પહેલાં Pythonમાં વિલંબની આગાહી કરવી છે. લક્ષ્ય શું હશે અને કઈ માહિતી દૂર કરશો?",
      "તાલીમ અને પરીક્ષણ માટે ડેટા કેવી રીતે વહેંચશો? બંને ભાગ અલગ કેમ રાખશો?",
      "{total}માંથી {right} આગાહી સાચી છે. ચોકસાઈ કેટલી અને ટીમને એનાથી શું સમજાય?",
      "વિલંબની ચેતવણી છતાં પાર્સલ સમયસર આવ્યું. આ કઈ ભૂલ છે અને તેની અસર શું છે?",
      "{alerts} ચેતવણીમાંથી {hits} સાચી હતી. પ્રિસિઝન કેટલું અને ગ્રાહકને કેવી રીતે સમજાવશો?",
      "{late} ડિલિવરી મોડી પડી અને આપણે {hits} ઓળખી. રિકોલ કેટલો અને એ પ્રિસિઝન કરતાં ક્યારે અગત્યનો છે?",
    ],
    sales: [
      "સ્વાગત છે! દુકાનદાર ઑનલાઇન ઓર્ડર લેવા માંગે છે. જરૂરિયાત અને બજેટ જાણવા શું પૂછશો?",
      "{small} ઓર્ડરની આશા છે. બેઝિકમાં 20 ઓર્ડર માટે મહિને 199 રૂપિયા મોંઘા લાગે છે. શું કહેશો?",
      "તેમણે સોમવારથી બેઝિક પસંદ કર્યો છે. વેચાણ અને આગળનું પગલું કેવી રીતે નક્કી કરશો?",
      "ફોનથી તેમના કામમાં ખલેલ પડે છે. ફરી સંપર્ક કરવા માટે મંજૂરી, સમય અને માધ્યમ કેવી રીતે નક્કી કરશો?",
      "તહેવારમાં {orders} ઓર્ડરની આશા છે. પ્રોમાં 399 રૂપિયામાં 60 ઓર્ડર છે. કયો પ્લાન શા માટે સૂચવશો?",
      "લેબલ છાપવાની સમસ્યાને કારણે તેઓ પ્લાન રદ કરવા માંગે છે. દબાણ કર્યા વિના કેવી રીતે મદદ કરશો?",
    ],
  },
  kn: {
    dsa: [
      "ಸ್ವಾಗತ! ದಿನದ ಆರ್ಡರ್‌ಗಳು {list}. {code} ನಲ್ಲಿ ಮೂರನೇ ದಿನದ ಇಂಡೆಕ್ಸ್ ಮತ್ತು ಮೌಲ್ಯ ಎಷ್ಟು?",
      "ಪಟ್ಟಿ ಕ್ರಮದಲ್ಲಿಲ್ಲದಿದ್ದರೆ {x} ಅನ್ನು ಒಂದೊಂದಾಗಿ ಹೇಗೆ ಹುಡುಕುತ್ತೀರಿ? ಸಿಗದಿದ್ದರೆ ಏನು ನೀಡುತ್ತೀರಿ?",
      "ಈಗ ಸಂಖ್ಯೆಗಳು ಕ್ರಮದಲ್ಲಿವೆ. ಮೂಲ ಪಟ್ಟಿಯಲ್ಲಿ ಬೈನರಿ ಸರ್ಚ್ ಮೂಲಕ {x} ಹುಡುಕುವ ಹಂತಗಳನ್ನು ಹೇಳಿ.",
      "ಪ್ರತಿ ದಿನದವರೆಗಿನ ಮೊತ್ತವನ್ನು ಹೇಗೆ ಲೆಕ್ಕ ಹಾಕುತ್ತೀರಿ? ನಾಲ್ಕೂ ಮೊತ್ತಗಳನ್ನು ಹೇಳಿ.",
      "ಎರಡು ಮತ್ತು ಮೂರನೇ ದಿನ ಸೇರಿ ಎಷ್ಟು ಆರ್ಡರ್‌ಗಳು ಬಂದವು? ಯಾವ ಎರಡು ಮೊತ್ತಗಳನ್ನು ಬಳಸಿದಿರಿ?",
      "ಎರಡು ದಿನದ ವಿಂಡೋವನ್ನು ಒಂದು ದಿನ ಮುಂದೆ ಹೇಗೆ ಸರಿಸುತ್ತೀರಿ? ಹೊಸ ಮೊತ್ತ ಎಷ್ಟು?",
    ],
    aiml: [
      "ಸ್ವಾಗತ! ಕಳುಹಿಸುವ ಮೊದಲೇ Python ಮೂಲಕ ವಿಳಂಬ ಊಹಿಸಬೇಕು. ಗುರಿ ಏನು ಮತ್ತು ಯಾವ ಮಾಹಿತಿಯನ್ನು ಬಿಡುತ್ತೀರಿ?",
      "ತರಬೇತಿ ಮತ್ತು ಪರೀಕ್ಷೆಗೆ ಡೇಟಾವನ್ನು ಹೇಗೆ ವಿಭಜಿಸುತ್ತೀರಿ? ಎರಡನ್ನೂ ಪ್ರತ್ಯೇಕವಾಗಿ ಏಕೆ ಇಡಬೇಕು?",
      "{total} ಊಹೆಗಳಲ್ಲಿ {right} ಸರಿ. ನಿಖರತೆ ಎಷ್ಟು ಮತ್ತು ತಂಡಕ್ಕೆ ಅದರಿಂದ ಏನು ತಿಳಿಯುತ್ತದೆ?",
      "ವಿಳಂಬದ ಎಚ್ಚರಿಕೆ ಬಂದರೂ ಪಾರ್ಸೆಲ್ ಸಮಯಕ್ಕೆ ಬಂತು. ಇದು ಯಾವ ತಪ್ಪು ಮತ್ತು ಇದರ ಪರಿಣಾಮ ಏನು?",
      "{alerts} ಎಚ್ಚರಿಕೆಗಳಲ್ಲಿ {hits} ಸರಿ. ಪ್ರಿಸಿಷನ್ ಎಷ್ಟು ಮತ್ತು ಗ್ರಾಹಕರಿಗೆ ಹೇಗೆ ವಿವರಿಸುತ್ತೀರಿ?",
      "{late} ಡೆಲಿವರಿಗಳು ತಡವಾದವು. ನಾವು {hits} ಗುರುತಿಸಿದೆವು. ರಿಕಾಲ್ ಎಷ್ಟು ಮತ್ತು ಅದು ಪ್ರಿಸಿಷನ್‌ಗಿಂತ ಯಾವಾಗ ಮುಖ್ಯ?",
    ],
    sales: [
      "ಸ್ವಾಗತ! ಅಂಗಡಿಯವರು ಆನ್‌ಲೈನ್ ಆರ್ಡರ್ ಪಡೆಯಲು ಬಯಸುತ್ತಾರೆ. ಅಗತ್ಯ ಮತ್ತು ಬಜೆಟ್ ತಿಳಿಯಲು ಏನು ಕೇಳುತ್ತೀರಿ?",
      "ಅವರು {small} ಆರ್ಡರ್ ನಿರೀಕ್ಷಿಸಿದ್ದಾರೆ. ಬೇಸಿಕ್‌ನಲ್ಲಿ 20 ಆರ್ಡರ್‌ಗೆ ತಿಂಗಳಿಗೆ 199 ರೂಪಾಯಿ ದುಬಾರಿ ಎನ್ನುತ್ತಾರೆ. ಏನು ಹೇಳುತ್ತೀರಿ?",
      "ಸೋಮವಾರದಿಂದ ಬೇಸಿಕ್ ಆಯ್ಕೆ ಮಾಡಿದ್ದಾರೆ. ಮಾರಾಟ ಮತ್ತು ಮುಂದಿನ ಹೆಜ್ಜೆಯನ್ನು ಹೇಗೆ ಖಚಿತಪಡಿಸುತ್ತೀರಿ?",
      "ಕರೆಗಳು ಕೆಲಸಕ್ಕೆ ಅಡ್ಡಿಯಾಗುತ್ತವೆ. ಮತ್ತೆ ಸಂಪರ್ಕಿಸಲು ಅನುಮತಿ, ಸಮಯ ಮತ್ತು ಮಾಧ್ಯಮ ಹೇಗೆ ನಿರ್ಧರಿಸುತ್ತೀರಿ?",
      "ಹಬ್ಬಕ್ಕೆ {orders} ಆರ್ಡರ್ ನಿರೀಕ್ಷಿಸಿದ್ದಾರೆ. ಪ್ರೋದಲ್ಲಿ 399 ರೂಪಾಯಿಗೆ 60 ಆರ್ಡರ್. ಯಾವ ಪ್ಲಾನ್ ಏಕೆ ಸೂಚಿಸುತ್ತೀರಿ?",
      "ಲೇಬಲ್ ಮುದ್ರಿಸಲು ಆಗದೆ ರದ್ದು ಮಾಡಲು ಬಯಸುತ್ತಾರೆ. ಒತ್ತಡ ಹೇರದೆ ಹೇಗೆ ಸಹಾಯ ಮಾಡುತ್ತೀರಿ?",
    ],
  },
  ml: {
    dsa: [
      "സ്വാഗതം! ദിവസത്തെ ഓർഡറുകൾ {list}. {code} ഉപയോഗിക്കുമ്പോൾ മൂന്നാം ദിവസത്തെ ഇൻഡക്സും മൂല്യവും എന്താണ്?",
      "പട്ടിക ക്രമത്തിലല്ലെങ്കിൽ {x} ഓരോന്നായി എങ്ങനെ കണ്ടെത്തും? കിട്ടിയില്ലെങ്കിൽ എന്ത് തിരികെ നൽകും?",
      "ഇപ്പോൾ സംഖ്യകൾ ക്രമത്തിലാണ്. ആദ്യ പട്ടികയിൽ ബൈനറി സെർച്ച് വഴി {x} കണ്ടെത്തുന്ന ഘട്ടങ്ങൾ പറയൂ.",
      "ഓരോ ദിവസം വരെയുള്ള ആകെ തുക എങ്ങനെ കണക്കാക്കും? നാലു തുകകളും പറയൂ.",
      "രണ്ടും മൂന്നും ദിവസങ്ങളിൽ ആകെ എത്ര ഓർഡറുകൾ വന്നു? ഏതൊക്കെ തുകകൾ ഉപയോഗിച്ചു?",
      "രണ്ടു ദിവസത്തെ വിൻഡോ ഒരു ദിവസം മുന്നോട്ട് എങ്ങനെ നീക്കും? പുതിയ ആകെ തുക എത്ര?",
    ],
    aiml: [
      "സ്വാഗതം! അയയ്ക്കും മുമ്പ് Python ഉപയോഗിച്ച് വൈകുമോ എന്ന് പ്രവചിക്കണം. ലക്ഷ്യമെന്താണ്, ഏത് വിവരം ഒഴിവാക്കും?",
      "പരിശീലനത്തിനും പരിശോധനയ്ക്കും ഡാറ്റ എങ്ങനെ വിഭജിക്കും? രണ്ടും വേർതിരിക്കുന്നത് എന്തിന്?",
      "{total} പ്രവചനങ്ങളിൽ {right} ശരിയാണ്. കൃത്യത എത്ര, ഇത് ടീമിന് എന്താണ് വ്യക്തമാക്കുന്നത്?",
      "വൈകുമെന്ന് അറിയിച്ചിട്ടും പാർസൽ സമയത്ത് വന്നു. എന്ത് തരം പിഴവാണിത്? എന്താണ് അതിന്റെ ഫലം?",
      "{alerts} മുന്നറിയിപ്പുകളിൽ {hits} ശരിയായിരുന്നു. പ്രിസിഷൻ എത്ര, ഉപഭോക്താവിന് എങ്ങനെ വിശദീകരിക്കും?",
      "{late} ഡെലിവറികൾ വൈകി. അതിൽ {hits} കണ്ടെത്തി. റീകോൾ എത്ര? അത് പ്രിസിഷനേക്കാൾ എപ്പോൾ പ്രധാനമാകും?",
    ],
    sales: [
      "സ്വാഗതം! കടയുടമ ഓൺലൈൻ ഓർഡർ എടുക്കാൻ ആഗ്രഹിക്കുന്നു. ആവശ്യവും ബജറ്റും അറിയാൻ എന്തു ചോദിക്കും?",
      "{small} ഓർഡറുകളാണ് പ്രതീക്ഷ. ബേസിക്കിൽ 20 ഓർഡറിന് മാസം 199 രൂപ കൂടുതലാണെന്ന് പറയുന്നു. എന്തു പറയും?",
      "തിങ്കൾ മുതൽ ബേസിക് തിരഞ്ഞെടുത്തു. വിൽപ്പനയും അടുത്ത നടപടിയും എങ്ങനെ ഉറപ്പിക്കും?",
      "വിളികൾ ജോലിക്ക് തടസ്സമാണ്. വീണ്ടും ബന്ധപ്പെടാനുള്ള അനുമതി, സമയം, മാർഗം എങ്ങനെ തീരുമാനിക്കും?",
      "ഉത്സവത്തിന് {orders} ഓർഡറുകൾ പ്രതീക്ഷിക്കുന്നു. പ്രോയിൽ 399 രൂപയ്ക്ക് 60 ഓർഡർ. ഏത് പ്ലാൻ എന്തുകൊണ്ട് നിർദേശിക്കും?",
      "ലേബൽ അച്ചടിക്കാൻ കഴിയാത്തതിനാൽ റദ്ദാക്കാൻ ആഗ്രഹിക്കുന്നു. സമ്മർദം ചെലുത്താതെ എങ്ങനെ സഹായിക്കും?",
    ],
  },
};

type Round = { prompt: string; checks: [string, string] };
export type Interview = {
  partner: "Sayan";
  alternate: boolean;
  goal: string;
  stages: Round[];
  track: string;
  previousScore?: number;
};

const codeNames = { c: "C", cpp: "C++", java: "Java", python: "Python" };
const communication: Questions[] = [
  [
    "Welcome! Imagine you're on our support team. Today's report is late because the refund figures haven't arrived. Give me a short update and tell me what's next.",
    "Your lead responds, ‘Send something soon.’ What would you ask to clarify the deadline and what they actually need?",
    "A customer was promised a refund by six. We can only guarantee a status update by then. Show me how you would handle that call.",
    "You discover a teammate made that promise twice. How would you give them constructive feedback in private?",
    "Your shift ends at five. Your lead insists you personally call at six. How would you push back and still look after the customer?",
    "I'm taking the next shift. Hand over the case to me so that the customer receives the promised update on time.",
  ],
  [
    "Welcome! A bug has delayed a release. You're coordinating the launch. How would you update the team and set expectations for the next update?",
    "Your manager says, ‘Update everyone now.’ How would you clarify the audience and the information each group needs?",
    "A teammate promised a customer a fix today. Only a review by three is confirmed. Respond to the frustrated customer.",
    "How would you tell your teammate what went wrong and suggest a more accurate way to communicate progress?",
    "I'm asking you to cover the review at three, but you're already leading a demo. How would you disagree respectfully and offer an alternative?",
    "I agree to take the review. Give me a handover that makes ownership, action and timing unambiguous.",
  ],
];

export function interviewQuestions(path: InterviewPath, alternate: boolean) {
  const { language, skill, interview } = path;
  const code = interview in codeNames ? codeNames[interview as keyof typeof codeNames] : "";
  const figures = alternate
    ? { list: "3, 5, 8, 12", x: 5, total: 20, right: 15, alerts: 8, hits: 6, late: 9, small: 8, orders: 16 }
    : { list: "2, 4, 7, 9", x: 7, total: 10, right: 7, alerts: 4, hits: 3, late: 5, small: 12, orders: 36 };
  const values: Record<string, string | number> = { ...figures, code };
  const prompts = skill === "communication" ? communication[Number(alternate)] : scripts[language][skill];
  return prompts.map(line => line.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key])));
}

export function interviewCase(path: InterviewPath, track: string, last?: { attempts: number; score: number }): Interview {
  const { language, skill, interview } = path;
  const alternate = (last?.attempts ?? 0) % 2 === 1;
  const code = interview in codeNames ? codeNames[interview as keyof typeof codeNames] : "";
  const prompts = interviewQuestions(path, alternate);
  const rubric: Record<InterviewPath["skill"], Round["checks"][]> = {
    dsa: [
      ["Third day is at zero-based index 2 in " + code, alternate ? "Reads value 8" : "Reads value 7"],
      ["Linear scan comparing each value to the target", "Indicates no match after the scan, e.g. return -1"],
      ["Compare to the midpoint and discard the impossible half", alternate ? "Locate 5 at index 1" : "Locate 7 at index 2"],
      ["Add each count to the preceding total", alternate ? "Running totals 3, 8, 16, 28" : "Running totals 2, 6, 13, 22"],
      ["Subtract day one's total from day three's", alternate ? "16 minus 3 gives 13" : "13 minus 2 gives 11"],
      [alternate ? "Subtract 5 and add 12" : "Subtract 4 and add 9", alternate ? "New total 20" : "New total 16"],
    ],
    aiml: [
      ["Actual late versus on-time label", "Exclude a field unavailable at dispatch, like actual arrival time"],
      ["Train on one subset, evaluate on a separate subset", "Explain generalisation or avoiding leakage"],
      [alternate ? "Accuracy 15/20 = 75%" : "Accuracy 7/10 = 70%", "Proportion of all predictions correct"],
      ["False positive, predicted late but actually on time", "Concrete consequence, e.g. unnecessary customer worry"],
      ["Precision = correct alerts / alerts = 75%", "Three out of four warnings are reliable, or equivalent"],
      [alternate ? "Recall = 6/9, about 67%" : "Recall = 3/5 = 60%", "Explain a case where missing late deliveries is especially costly"],
    ],
    communication: [
      ["Clearly explain the delay", "Provide a concrete next step or update time"],
      [alternate ? "Identify who needs the update" : "Clarify a precise deadline", "Ask what information or scope is needed"],
      ["Acknowledge the customer's frustration", "State the confirmed commitment without guaranteeing an unconfirmed outcome"],
      ["Describe the specific issue and its effect respectfully", "Suggest an actionable improvement"],
      ["Explain the scheduling conflict respectfully", "Offer a feasible alternative"],
      ["Name who owns the next action", "Specify the next action and agreed time"],
    ],
    sales: [
      ["Ask about volume or needs", "Ask about budget or price constraints"],
      ["Acknowledge price concern", "Give a relevant benefit or explore value without invented promises"],
      ["Confirm Basic at 199 per month starting Monday", "Agree a concrete next step"],
      ["Ask permission for a useful check-in", "Agree a time and non-phone channel"],
      [alternate ? "Basic fits 16 orders, avoid unnecessary upgrade" : "Pro fits 36 orders", "Explain the capacity or price trade-off honestly"],
      ["Address label printing difficulty with practical support", "Respect the decision to cancel without pressure"],
    ],
  };
  return {
    partner: "Sayan", track, alternate, previousScore: last?.score,
    goal: [interviewLabels[language].title, code].filter(Boolean).join(" · "),
    stages: prompts.map((prompt, i) => ({ prompt, checks: rubric[skill][i] })),
  };
}
