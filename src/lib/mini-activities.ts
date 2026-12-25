import type { Profile, SpokenLanguage } from "./profile";
import { salesLesson } from "./sales";
import { miniCopy } from "./mini-copy";
import { previewLabels } from "./exercise-i18n";

// A single answer asks for a choice. Multiple positions either fill labelled
// gaps or put pieces in sequence. A worked example needs no answer.
export type MiniCard = {
  guide: string;
  prompt: string;
  proof: string;
  quote?: string;
  snippet?: string;
  values?: string[];
  marks?: number[];
  labels?: string[];
  slots?: string[];
  choices?: string[];
  answer?: number[];
  lang?: string;
};

type Words = (typeof miniCopy)["en"];
type Code = Pick<Profile, "language">["language"];

function array(language: Code, values: string[]) {
  const list = values.join(", ");
  switch (language) {
    case "cpp":
      return "std::array<int, " + values.length + "> stock = {" + list + "};";
    case "c":
      return "int stock[] = {" + list + "};";
    case "java":
      return "int[] stock = {" + list + "};";
    default:
      return "stock = [" + list + "]";
  }
}

function print(language: Code, value: string) {
  switch (language) {
    case "cpp": return "std::cout << " + value + ";";
    case "c": return 'printf("%d", ' + value + ');';
    case "java": return "System.out.println(" + value + ");";
    default: return "print(" + value + ")";
  }
}

function algorithm(language: Code, stage: number, at: number, words: Words): MiniCard {
  const py = language === "python";
  const values = stage === 1 ? ["3", "5", "8", "11", "14"] : ["9", "4", "6", "8"];
  const list = array(language, values) + "\n";
  const show = (v: string) => list + print(language, v);
  const guide = [words.index, words.binary, words.range][stage];
  const next = [words.first, words.tally, words.move][stage];
  const examples = [
    { marks: [1], snippet: show("stock[1]"), proof: "stock[1] → 4" },
    { marks: [3, 4], snippet: py ? "target = 11\nmid = 2" : "int target = 11;\nint mid = 2;", proof: "stock[2] = 8 < 11 → [3, 4]" },
    { marks: [1, 2], snippet: "prefix = [0, 9, 13, 19, 27]", proof: "prefix[3] − prefix[1] = 19 − 9 = 10" },
  ];
  if (at === 0) return { values, guide, prompt: "", ...examples[stage] };
  if (at === 1) {
    const quizzes = [
      { snippet: show("stock[2]"), choices: ["4", "6", "8"], answer: [1], proof: "stock[2] → 6" },
      { snippet: list + (py ? "mid = 2\nif stock[mid] > 5:\n    print(mid - 1)" : "int mid = 2;\nif (stock[mid] > 5) {\n    " + print(language, "mid - 1") + "\n}"), choices: ["1", "2", "3"], answer: [0], proof: "8 > 5 → 2 − 1 = 1" },
      { snippet: show("stock[1] + stock[2] + stock[3]"), choices: ["19", "27", "18"], answer: [2], proof: "4 + 6 + 8 = 18" },
    ];
    return { guide, values, prompt: words.output, ...quizzes[stage] };
  }
  if (at === 4) {
    const sequence = [
      { snippet: "stock[i] == 6", choices: ["4", "6", "9"], answer: [2, 0, 1], proof: "9 → 4 → 6" },
      { snippet: "total = 0\ntotal += stock[i]    (i = 0, 1, 2)", choices: ["16", "3", "8"], answer: [1, 2, 0], proof: "3 → 3 + 5 → 8 + 8" },
      { snippet: "stock[i] + stock[i + 1]    (i = 0, 1, 2)", choices: ["10", "13", "14"], answer: [1, 0, 2], proof: "9 + 4 → 4 + 6 → 6 + 8" },
    ];
    return { guide: next, values, prompt: words.order, ...sequence[stage] };
  }
  if (at === 5) {
    const prediction = [
      { snippet: list + (py ? "for i, n in enumerate(stock):\n    if n < 7:\n        print(i)\n        break" : "for (int i = 0; i < 4; i++) {\n    if (stock[i] < 7) {\n        " + print(language, "i") + "\n        break;\n    }\n}"), choices: ["4", "2", "1"], answer: [2], proof: "9 ≥ 7 → 4 < 7 → i = 1" },
      { snippet: show("stock[0] + stock[1] + stock[2]"), choices: ["8", "16", "11"], answer: [1], proof: "3 + 5 + 8 = 16" },
      { snippet: show("13 - stock[0] + stock[2]"), choices: ["10", "19", "15"], answer: [0], proof: "13 − 9 + 6 = 10" },
    ];
    return { guide: next, values, prompt: words.output, ...prediction[stage] };
  }

  const bugs = [
    {
      snippet: list + (py ? "i = 0\nif stock[i] == 6:\n    print(i)" : "int i = 0;\nif (stock[i] == 6) {\n    " + print(language, "i") + "\n}"),
      slots: ["i = 0", words.output],
      choices: ["i = 3", "6", "2", "i = 2"],
      answer: [3, 2],
      proof: "stock[2] = 6 → i = 2",
    },
    {
      snippet: list + (py ? "total = 0\nfor n in stock:\n    total = n\nprint(total)" : "int total = 0;\nfor (int i = 0; i < 5; i++) {\n    int n = stock[i];\n    total = n;\n}\n" + print(language, "total")),
      slots: ["total = n", words.output],
      choices: ["total += n", "14", "total -= n", "41"],
      answer: [0, 3],
      proof: "3 + 5 + 8 + 11 + 14 = 41",
    },
    {
      snippet: list + (py ? "total = stock[0] + stock[1]\n" : "int total = stock[0] + stock[1];\n") + print(language, "total - stock[1] + stock[2]"),
      slots: ["− stock[1]", words.output],
      choices: ["15", "− stock[0]", "10", "− stock[3]"],
      answer: [1, 2],
      proof: "9 + 4 − 9 + 6 = 10",
    },
  ];
  return { values, guide: next, prompt: words.repair, ...bugs[stage] };
}

function machineLearning(stage: number, at: number, words: Words, locale: SpokenLanguage): MiniCard {
  const ui = previewLabels(locale);
  const guide = [words.feature, words.accuracy, words.precision][stage];
  const next = [words.split, words.falseAlert, words.recall][stage];
  const batch = "actual = [1, 0, 1, 1, 0]\npred   = [1, 1, 0, 1, 0]\n";
  const summary = "hits = 2\nalerts = 3\nlate = 4\n";
  const examples = [
    { values: ["8", "3", "1"], labels: ["km", "items", "late"], marks: [2], snippet: 'X = orders[["km", "items"]]\ny = orders["late"]', proof: "km + items → late" },
    { values: ["1=1", "0≠1", "1≠0", "1=1", "0=0"], labels: ["#1", "#2", "#3", "#4", "#5"], marks: [0, 3, 4], snippet: batch, proof: "3 / 5 = 60%" },
    { values: ["2", "3", "4"], labels: [ui.hits, ui.alerts, ui.late], marks: [0, 1], snippet: summary + "precision = hits / alerts", proof: "2 / 3 ≈ 66.7%" },
  ];
  if (at === 0) return { guide, prompt: "", ...examples[stage] };
  if (at === 1) {
    const questions = [
      { snippet: 'X = orders[["km", ___]]\ny = orders["late"]', choices: ['"late"', '"items"', '"actual_delivery_time"'], answer: [1], proof: "km + items → late" },
      { snippet: batch + "pairs = zip(actual, pred)\nprint(sum(a == p for a, p in pairs))", choices: ["5", "2", "3"], answer: [2], proof: "#1, #4, #5 → 3" },
      { snippet: summary + "print(round(100 * hits / alerts, 1))", choices: ["66.7", "50.0", "75.0"], answer: [0], proof: "2 / 3 × 100 ≈ 66.7" },
    ];
    return { guide, prompt: stage === 0 ? ui.blank : words.output, ...questions[stage] };
  }
  if (at === 4) {
    const pairs = [
      { snippet: "orders = 100\ntest_size = 0.25", slots: ["train", "test"], choices: ["25", "75", "50"], answer: [1, 0], proof: "100 × 0.25 = 25 → 100 − 25 = 75" },
      { snippet: batch, slots: ["#2 · (actual, pred)", "#3 · (actual, pred)"], choices: ["(1, 1)", "(1, 0)", "(0, 1)"], answer: [2, 1], proof: "#2 → (0, 1) · #3 → (1, 0)" },
      { snippet: summary, slots: ["precision", "recall"], choices: ["66.7%", "75%", "50%"], answer: [0, 2], proof: "2 / 3 ≈ 66.7% · 2 / 4 = 50%" },
    ];
    return { guide: next, prompt: words.match, ...pairs[stage] };
  }
  if (at === 5) {
    const quizzes = [
      { snippet: "orders = 200\ntest_size = 0.15\nprint(int(orders * test_size))", choices: ["15", "170", "30"], answer: [2], proof: "200 × 0.15 = 30" },
      { snippet: batch + "pairs = zip(actual, pred)\nprint(sum(a == 0 and p == 1\n          for a, p in pairs))", choices: ["1", "2", "3"], answer: [0], proof: "#2 → (0, 1)" },
      { snippet: "hits = 3\nlate = 5\nprint(100 * hits / late)", choices: ["40.0", "60.0", "75.0"], answer: [1], proof: "3 / 5 × 100 = 60" },
    ];
    return { guide: next, prompt: words.output, ...quizzes[stage] };
  }
  const repairs = [
    {
      snippet: "orders = 120\ntest_size = 0.25\ntrain = int(orders * test_size)\nprint(train)",
      slots: ["orders * test_size", words.output],
      choices: ["orders / test_size", "90", "orders * (1 - test_size)", "30"],
      answer: [2, 1],
      proof: "120 × (1 − 0.25) = 90",
    },
    {
      snippet: batch + "pairs = zip(actual, pred)\nfalse_alarms = sum(a == 1 and p == 1\n                   for a, p in pairs)\nprint(false_alarms)",
      slots: ["a == 1 and p == 1", words.output],
      choices: ["a == 0 and p == 1", "a == 1 and p == 0", "2", "1"],
      answer: [0, 3],
      proof: "#2 → (0, 1) → 1",
    },
    {
      snippet: "hits = 3\nlate = 4\nalerts = 5\nrecall = hits / alerts\nprint(100 * recall)",
      slots: ["hits / alerts", words.output],
      choices: ["75.0", "hits / late", "60.0", "late / hits"],
      answer: [1, 0],
      proof: "3 / 4 × 100 = 75",
    },
  ];
  return { guide: next, prompt: words.repair, ...repairs[stage] };
}

// The dialogue is the material learners are practising in English. Directions
// and coaching use the interface language.
const exchanges = [
  [
    ["Can we publish the menu?", "Two prices need checking. I’ll send the final menu by noon."],
    ["When will the revised poster be ready?", "I’ll try.", "One photo needs approval. I’ll send it by 4 PM.", "It’s nearly ready."],
    ["Please send the figures.", "Do you need", "the June figures", "or the July ones?"],
    ["Can I have the report before the call?", "Which report, and what time does the call start?", "I’ll look into it.", "I’ll send them all tonight."],
  ],
  [
    ["My refund hasn’t arrived.", "I’m sorry you’re still waiting. I’ll check its status and update you by 6 PM."],
    ["The bank hasn’t confirmed a date. When will I get my refund?", "Today, for sure.", "It should be any minute.", "I’ll send a status update by six. The refund date is still unconfirmed."],
    ["Does this graph show weekly orders?", "These bars show", "daily totals.", "Could we change the title?"],
    ["Is this price list clear?", "It’s a mess.", "Please add ₹ to the price column so customers know the currency.", "Make it nicer."],
  ],
  [
    ["Can you join our 2 PM call?", "I’m with a client until 2:30. Could I join then?"],
    ["You’re on a delivery until noon. Can you check inventory at 11?", "I’m out until noon. Would 12:15 work?", "I’ll try to do both.", "No chance."],
    ["Who will confirm the booking?", "Tara, please call", "the guest before 5 PM", "and log the result."],
    ["We need to hand over the parcel.", "It’s nearly ready.", "Someone should sort it out.", "Rehan, please seal it by 4 PM and message the team when it’s ready."],
  ],
];

function communication(stage: number, at: number, words: Words, guide: string): MiniCard {
  const [demo, first, order, last] = exchanges[stage];
  if (at === 0)
    return { lang: "en", guide, quote: demo[0], prompt: "", proof: demo[1] };
  if (at === 4)
    return {
      lang: "en", guide, quote: order[0], prompt: words.order,
      choices: [order[2], order[3], order[1]], answer: [2, 0, 1],
      proof: order.slice(1).join(" "),
    };
  const [quote, ...choices] = at === 1 ? first : last;
  const correct = (at === 1 ? [1, 2, 0] : [0, 1, 2])[stage];
  return { lang: "en", guide, quote, prompt: words.reply, choices, answer: [correct], proof: choices[correct] };
}

function sales(language: Code, lesson: number, at: number, words: Words): MiniCard {
  const { opening, questions, prompt: guide, lang } = salesLesson(language, lesson);
  const [[ask, reply], [askNext, replyNext]] = questions;
  if (at === 0) return { lang, guide, quote: opening, prompt: "", proof: ask };
  // Use an unrelated statement so two plausible quantities cannot be correct.
  const other = salesLesson(language, [3, 3, 5, 0, 3, 2][lesson]).questions[0][1];
  if (at === 4) {
    const positions = lesson === 1 ? [2, 0] : lesson === 3 ? [0, 1] : [1, 2];
    const choices = [other, other, other];
    choices[positions[0]] = reply;
    choices[positions[1]] = replyNext;
    return {
      lang, guide, quote: opening, prompt: words.match, slots: [ask, askNext],
      choices, answer: positions, proof: [reply, replyNext].join(" "),
    };
  }
  // Distractors are actual statements from another part of the shop owner's story.
  const options = at === 1 ? [reply, replyNext, other] : [replyNext, reply, other];
  const correct = (lesson + 1) % 3;
  const choices = options.map((_, index) => options[(index + 3 - correct) % 3]);
  return {
    lang, guide, quote: at === 1 ? ask : askNext, prompt: words.pair,
    choices, answer: [correct], proof: choices[correct],
  };
}

export function miniActivity(
  profile: Pick<Profile, "skill" | "language">,
  step: number,
  locale: SpokenLanguage,
  hint: string,
): MiniCard {
  const { skill, language } = profile;
  const words = miniCopy[locale];
  const stage = Math.floor(step / 8);
  const at = step % 8;
  switch (skill) {
    case "dsa": return algorithm(language, stage, at, words);
    case "aiml": return machineLearning(stage, at, words, locale);
    case "communication": return communication(stage, at, words, hint);
    case "sales": return sales(language, Math.floor(step / 4), at, words);
  }
}
