import type { ReactNode } from "react";
import type { Skill, SpokenLanguage, TrackLanguage } from "@/lib/profile";
import { localNames, skillLabels } from "@/lib/skill-locales";
import { lessonText } from "@/lib/lesson-locales";
import { salesLesson } from "@/lib/sales";

export const languageNames: Record<TrackLanguage, string> = {
  c: "C",
  cpp: "C++",
  java: "Java",
  python: "Python",
  ...localNames.en,
};

export function localizedLanguageName(language: TrackLanguage, locale: SpokenLanguage) {
  if (language === "c" || language === "cpp" || language === "java" || language === "python")
    return languageNames[language];
  return localNames[locale][language];
}

export const skills = [
  {
    id: "dsa",
    name: "Algorithms (DSA)",
    task: "C, C++, Java or Python",
    milestones: ["Array basics", "Search and sum", "Range queries"],
    lessons: [
      ["Read an array", "Use an index to get the right value from a list."],
      ["Find a match", "Scan an array one element at a time."],
      ["Search a sorted array", "Narrow the search by half with each step."],
      ["Build running totals", "Add each new value to the total so far."],
      [
        "Query a range",
        "Subtract two running totals to add just the values you need.",
      ],
      [
        "Slide a window",
        "Update a group total as one value leaves and another enters.",
      ],
    ],
  },
  {
    id: "aiml",
    name: "AI & ML",
    task: "Machine learning in Python",
    milestones: ["Prepare the data", "Check predictions", "Evaluate a model"],
    lessons: [
      ["Choose the target", "Identify what you want a model to predict."],
      ["Split the data", "Keep a separate set of examples to test your model."],
      ["Measure accuracy", "Find out how often a model predicts correctly."],
      [
        "Spot a false alarm",
        "Find a late delivery alert that turned out to be wrong.",
      ],
      ["Measure precision", "Check how many alerts were correct."],
      ["Measure recall", "Check how many late deliveries the model caught."],
    ],
  },
  {
    id: "communication",
    name: "Communication skills",
    task: "Workplace English",
    milestones: ["Clear updates", "Tough conversations", "Teamwork"],
    lessons: [
      [
        "Give a clear update",
        "Explain a delay and tell your team what happens next.",
      ],
      ["Ask for clarification", "Turn a vague request into a specific plan."],
      [
        "The 6:01 callback",
        "Help a customer understand when to expect a refund.",
      ],
      [
        "Give useful feedback",
        "Describe a specific problem and suggest a fix.",
      ],
      [
        "Push back respectfully",
        "Explain a conflict and offer a realistic alternative.",
      ],
      ["Hand over a task", "Name the next owner, the action and the deadline."],
    ],
  },
  {
    id: "sales",
    name: "Sales",
    task: "Practise in 10 languages",
    milestones: ["Customer needs", "Closing and follow-up", "Customer loyalty"],
    lessons: [
      [
        "Discover the need",
        "Find out what a shop owner needs before you make an offer.",
      ],
      [
        "Handle a price objection",
        "Listen to the concern and offer an option that fits.",
      ],
      ["Close the sale", "Confirm the details and agree on the next step."],
      [
        "Follow up with permission",
        "Parthi has started using Pro. Agree on one useful check-in that fits her schedule.",
      ],
      [
        "Recommend an upgrade honestly",
        "Back on Basic after the busy season, Parthi expects a festival rush. Check whether she needs Pro.",
      ],
      [
        "Retain a customer",
        "Parthi is considering cancellation. Learn why and offer a solution she can accept or decline.",
      ],
    ],
  },
] as const;

export function skillCards(locale: SpokenLanguage) {
  return skills.map(({ id, name, task }) => {
    if (locale === "en") return { id, name, task };
    const [title, description] = skillLabels[locale][id];
    return { id, name: title, task: description };
  });
}

export function skillById(id: unknown, locale: SpokenLanguage = "en") {
  const skill = skills.find((s) => s.id === id);
  if (!skill || locale === "en") return skill;
  const [name, task, ...milestones] = skillLabels[locale][skill.id];
  const lessons =
    skill.id === "sales"
      ? skill.lessons.map((_, i) => {
          const { title, prompt } = salesLesson(locale, i);
          return [title, prompt] as const;
        })
      : lessonText[locale][skill.id];
  return { id: skill.id, name, task, milestones, lessons };
}

const ink = "#201e1b";
const teal = "#327e72";
const coral = "#f56882";
const lavender = "#a39af7";
const cream = "#ffffe6";
const gold = "#ffb433";

const illustrations = {
  dsa: (
    <g transform="rotate(-10 100 82)">
      <g transform="translate(26 21) skewX(9)">
        <rect width="132" height="94" rx="9" fill={gold} />
        <rect x="7" y="7" width="118" height="81" rx="4" />
        <path
          fill={cream}
          d="M46 29 24 47l22 18 6-8-13-10 13-10Zm40 0 22 18-22 18-6-8 13-10-13-10Z"
        />
        <path fill={coral} d="M70 22h10L62 72H52Z" />
      </g>
      <path d="M14 128h146l12-15v8l-15 18H23q-9 0-9-11Z" />
      <path fill={gold} d="M40 108h132l-18 22H14Z" />
      <path d="M46 111h109l-7 8H37Z" />
      <path fill={cream} d="M71 122h32l-5 6H65Z" />
    </g>
  ),
  aiml: (
    <g transform="rotate(9 100 82)">
      <path
        d="M32 31l68 50-68 53m0-103 68-6-68 109 69 3 66-57-67-55v112l-68-106m68 50 67-1"
        fill="none"
        stroke={ink}
        strokeWidth="6"
        strokeLinejoin="round"
      />
      <circle cx="32" cy="31" r="17" fill={teal} />
      <circle cx="32" cy="134" r="17" fill={teal} />
      <circle cx="100" cy="25" r="17" fill={cream} />
      <circle cx="101" cy="137" r="17" fill={cream} />
      <circle cx="100" cy="81" r="25" />
      <path
        fill={gold}
        d="M100 63q3 16 17 18-15 4-17 18-3-15-17-18 15-4 17-18"
      />
      <circle cx="167" cy="80" r="20" fill={coral} />
      <circle cx="167" cy="80" r="8" />
    </g>
  ),
  communication: (
    <g transform="rotate(-12 100 82)">
      <path d="M36 92V77a64 64 0 0 1 128 0v15h-14V77a50 50 0 0 0-100 0v15Z" />
      <path d="M156 97c0 32-13 45-49 45v-7c30 0 41-10 41-38Z" />
      <rect x="79" y="128" width="36" height="20" rx="10" />
      <circle cx="90" cy="138" r="4" fill={gold} />
      <g transform="rotate(-9 45 93)">
        <rect x="22" y="67" width="36" height="54" rx="18" />
        <rect x="40" y="60" width="28" height="68" rx="14" fill={lavender} />
      </g>
      <g transform="rotate(9 155 93)">
        <rect x="142" y="67" width="36" height="54" rx="18" />
        <rect x="132" y="60" width="28" height="68" rx="14" fill={lavender} />
      </g>
    </g>
  ),
  sales: (
    <g transform="rotate(-17 100 82)">
      <path d="M41 89h28l8 43q2 8-6 8H57Z" />
      <rect x="17" y="61" width="51" height="37" rx="15" />
      <path fill={cream} d="M50 58Q93 54 137 25v109Q95 105 50 101Z" />
      <path fill={gold} d="M55 57q24-2 45-12v69q-21-10-45-12Z" />
      <rect x="32" y="56" width="31" height="47" rx="8" fill={cream} />
      <ellipse cx="137" cy="79.5" rx="21" ry="55" />
      <ellipse fill={gold} cx="130" cy="79.5" rx="10" ry="21" />
      <path d="m162 57 14-16 6 7-17 13Zm4 19 23-3v10l-23-2Zm-4 26 3-4 17 12-6 7Z" />
    </g>
  ),
} satisfies Record<Skill, ReactNode>;

export function SkillArt({ skill }: { skill: Skill }) {
  return (
    <span className="skill-art" aria-hidden>
      <svg
        viewBox="0 0 200 164"
        width="100%"
        height="100%"
        fill={ink}
        focusable="false"
      >
        {illustrations[skill]}
      </svg>
    </span>
  );
}
