import { useState } from "react";
import { ArrowRight, MessageCircle, RotateCcw } from "lucide-react";
import { LessonIntro } from "./lesson-intro";
import { ResultCompanion } from "./companion";

import { skillById } from "./skills";
import { Button } from "./ui/button";
import { useLocale } from "./locale";
import { exerciseCopy } from "@/lib/exercise-i18n";

const situations = [
  {
    sender: "Isha · Team lead",
    message: "Can I send the client our weekly report at 2 PM?",
    context:
      "The figures are ready. You still need an hour to check them, so the earliest you can send the report is 3 PM.",
    question: "How would you respond?",
    choices: [
      [
        "Almost done. I’ll get back to you soon.",
        "Isha still has to guess when she can send the report. Give a time you can commit to.",
      ],
      [
        "The figures are in. I need an hour to check them, so I’ll send you the report by 3 PM.",
        "You explained the delay, named the remaining work and gave Isha a clear time to share with the client.",
      ],
      [
        "Sure, 2 PM is fine. I’ll try my best.",
        "That promise conflicts with the time you need for checks. Offer a realistic alternative.",
      ],
    ],
    answer: 1,
    result:
      "I’ll tell the client to expect the report after 3 PM. Thanks for letting me know.",
  },
  {
    sender: "Rohan · Project partner",
    message: "Can you send me the numbers before the meeting?",
    context:
      "You have two reports, one for online sales and one for store sales. You don’t know when Rohan’s meeting starts.",
    question: "Which reply clears up both details?",
    choices: [
      [
        "Of course. I’ll send all the files this afternoon.",
        "Sending everything leaves Rohan to find the right data. The meeting might also be earlier.",
      ],
      [
        "Which numbers do you need?",
        "This clarifies the report. You still need a deadline to plan the work.",
      ],
      [
        "Do you need online sales, store sales or both? What time should I send them by?",
        "You offered specific options and asked for the deadline in the same message.",
      ],
    ],
    answer: 2,
    result: "Just online sales, please. Could you send that by 11 AM?",
  },
  // Lesson 3 is the voice callback, rendered by the learning path.
  null,
  {
    sender: "Zoya · Analyst",
    message: "Is the chart clear enough for tomorrow’s sales review?",
    context:
      "The chart shows only online orders. Its title says “All sales”, so people might think it includes store orders too.",
    question: "Which feedback helps Zoya fix the issue?",
    choices: [
      [
        "The chart covers online orders, but the title suggests it includes store sales. Could you rename it “Online sales”?",
        "You pointed to the title, explained the likely mix-up and suggested a change Zoya can make.",
      ],
      [
        "The chart looks confusing. Please make it clearer before the review.",
        "Zoya still has to guess what confused you. Point to the words that might mislead the audience.",
      ],
      [
        "The chart looks great. I’ll explain it if somebody asks tomorrow.",
        "The title could mislead anyone who reads the chart later. Help Zoya make the meaning clear on the chart itself.",
      ],
    ],
    answer: 0,
    result:
      "Good catch. I’ll change the title to “Online sales” before I share it.",
  },
  {
    sender: "Aman · Shift lead",
    message: "Could you count the new stock at 4 PM? It takes half an hour.",
    context:
      "You’re covering the returns desk until 4:30 PM. You can start the count straight after and finish by 5 PM.",
    question: "How can you help without leaving the desk unattended?",
    choices: [
      [
        "Sure, I’ll start counting at four. I’ll keep an eye on the desk too.",
        "You’ve agreed to two jobs that need your attention in different places. Say when you’ll be free.",
      ],
      [
        "I’m on the returns desk until 4:30. I can count the stock then and finish by 5. Would that work?",
        "You explained the clash, offered a workable time and gave Aman a chance to confirm the plan.",
      ],
      [
        "Sorry, I’m too busy. Could someone else do it?",
        "You can help half an hour later. Offer that option so Aman can decide whether it meets the deadline.",
      ],
    ],
    answer: 1,
    result: "Five works. I’ll leave the stock list at the desk for you.",
  },
  {
    sender: "Priya · Evening shift",
    message: "I’m taking over now. What’s still open on the priority order?",
    context:
      "Order 53 is packed. Priya needs to print its label before the 6 PM pickup and mark it ready in the team chat.",
    question: "Which handover leaves no loose ends?",
    choices: [
      [
        "Order 53 is packed. Please take care of the rest this evening.",
        "“The rest” could mean several things. Spell out the label, the pickup deadline and how to confirm it’s ready.",
      ],
      [
        "Someone needs to print the label for order 53 before six. I think it’s almost ready.",
        "The task and deadline are clear, but nobody owns the job yet. Ask Priya directly and agree where she’ll confirm.",
      ],
      [
        "Priya, can you print the label for packed order 53 before the 6 PM pickup and mark it ready in the team chat?",
        "You named the owner, the action and the deadline. The team will also know when the order is ready.",
      ],
    ],
    answer: 2,
    result: "I’ll print the label now and confirm in the team chat before six.",
  },
] as const;

type CommunicationProps = {
  lesson: number;
  onPass?: () => void;
  onMistake?: () => void;
  onComplete: () => void;
};

export function Communication(props: CommunicationProps) {
  return <MessageChallenge key={props.lesson} {...props} />;
}

function MessageChallenge({ lesson, onComplete, onPass, onMistake }: CommunicationProps) {
  const { locale, t } = useLocale();
  const [choice, setChoice] = useState<number | null>(null);
  const scenario = situations[lesson];
  if (!scenario) return null;
  const course = skillById("communication", locale)!;
  const [title, prompt] = course.lessons[lesson];
  const local = exerciseCopy(locale);
  const copy = local?.communication[lesson];
  const correct = choice === scenario.answer;
  return (
    <main className="lesson-main">
      <LessonIntro skill="communication" topic={course.name} title={title} prompt={prompt} />
      <div className="scene">
        <section className="message-scene" lang="en">
          <h2>
            <MessageCircle size={23} aria-hidden />
            {scenario.sender}
          </h2>
          <p>{scenario.message}</p>
          {choice !== null && (
            <p className="outgoing">{scenario.choices[choice][0]}</p>
          )}
          {correct && <p>{scenario.result}</p>}
        </section>
        <section className="station" aria-label={t("Response")}>
          <p className="ticket">{copy?.[0] ?? scenario.context}</p>
          {choice === null ? (
            <div className="samples">
              <h2>{local?.ui.respond ?? scenario.question}</h2>
              {scenario.choices.map(([option], i) => (
                <button
                  lang="en"
                  className="example"
                  key={option}
                  onClick={() => {
                    setChoice(i);
                    if (i === scenario.answer) onPass?.();
                    else onMistake?.();
                  }}
                >
                  {option}
                  <ArrowRight size={18} aria-hidden />
                </button>
              ))}
            </div>
          ) : (
            <div className="feedback" data-pass={correct}>
              <div role="status">
                <h2>
                  <ResultCompanion passed={correct} />
                  {correct ? t("Clear communication") : t("One thing to fix")}
                </h2>
                <p>{copy?.[choice + 1] ?? scenario.choices[choice][1]}</p>
              </div>
              {correct ? (
                <Button variant="filled" onClick={onComplete}>
                  {t("Back to my path")} <ArrowRight size={17} />
                </Button>
              ) : (
                <Button variant="filled" onClick={() => setChoice(null)}>
                  <RotateCcw size={17} />
                  {t("Try again")}
                </Button>
              )}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
