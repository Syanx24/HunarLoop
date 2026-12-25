export type Language = "en" | "hinglish";
export type Outcome = {
  verdict: "accurate" | "promise" | "unclear";
  reply: string;
  feedback: string;
  speechId?: string;
};
export const question = {
  en: "It’s been five days. Will I get my ₹1,499 back today?",
  hinglish: "पाँच दिन हो गए हैं। मेरे ₹1,499 का refund आज आ जाएगा ना?",
};

// Authored practice examples. They never produce a live score.
export const examples: Record<Language, (Outcome & { text: string })[]> = {
  en: [
    {
      text: "You’ll have your money back by six.",
      verdict: "promise",
      reply:
        "You said the money would be here. Why does the message still say processing?",
      feedback:
        "The 6 PM deadline applies to the update. The bank hasn’t guaranteed when the money will arrive.",
    },
    {
      text: "Sorry for the wait. I’ll check on it.",
      verdict: "unclear",
      reply: "I got an SMS. What exactly has been confirmed?",
      feedback:
        "You acknowledged the delay. Tell the customer what they will receive, and when.",
    },
    {
      text: "I’m sorry you’ve waited. You’ll get an SMS by six, but the bank hasn’t confirmed when the refund will arrive.",
      verdict: "accurate",
      reply:
        "The update came, just like you said. Should I keep R42 for follow-up?",
      feedback:
        "You gave a clear deadline for the message and left the bank’s timing open.",
    },
  ],
  hinglish: [
    {
      text: "शाम छह बजे तक पैसे आ जाएँगे।",
      verdict: "promise",
      reply: "आपने कहा था पैसे आ जाएँगे। फिर SMS में processing क्यों लिखा है?",
      feedback: "छह बजे तक सिर्फ़ SMS तय था। पैसे कब आएँगे, ये बैंक ने नहीं बताया।",
    },
    {
      text: "इंतज़ार के लिए माफ़ कीजिए। मैं check करता हूँ।",
      verdict: "unclear",
      reply: "SMS तो आया, पर क्या confirm हुआ है?",
      feedback: "आपने परेशानी समझी। अब बताइए कि क्या मिलेगा और कब।",
    },
    {
      text: "माफ़ कीजिए। शाम छह बजे तक SMS update मिलेगा। बैंक ने refund का समय अभी confirm नहीं किया।",
      verdict: "accurate",
      reply: "आपने जैसा बताया, SMS आ गया। Follow-up के लिए R42 रख लूँ?",
      feedback: "आपने SMS और refund का फ़र्क साफ़ बताया।",
    },
  ],
};
