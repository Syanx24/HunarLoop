import { useState } from "react";
import { ArrowRight, MessageCircle, RotateCcw } from "lucide-react";
import { LessonIntro } from "./lesson-intro";
import { ResultCompanion } from "./companion";

import { skillById } from "./skills";
import { Button } from "./ui/button";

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
] as const;

export function Communication({
  lesson,
  onComplete,
}: {
  lesson: number;
  onComplete: () => void;
}) {
  const [choice, setChoice] = useState<number | null>(null);
  const scenario = situations[lesson];
  const [title, prompt] = skillById("communication")!.lessons[lesson];
  const correct = choice === scenario.answer;
  return (
    <main className="lesson-main">
      <LessonIntro skill="communication" title={title} prompt={prompt} />
      <div className="scene">
        <section className="message-scene">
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
        <section className="station" aria-label="Response">
          <p className="ticket">{scenario.context}</p>
          {choice === null ? (
            <div className="samples">
              <h2>{scenario.question}</h2>
              {scenario.choices.map(([option], i) => (
                <button
                  className="example"
                  key={option}
                  onClick={() => setChoice(i)}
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
                  {correct ? "Clear communication" : "One thing to fix"}
                </h2>
                <p>{scenario.choices[choice][1]}</p>
              </div>
              {correct ? (
                <Button variant="filled" onClick={onComplete}>
                  Back to my path <ArrowRight size={17} />
                </Button>
              ) : (
                <Button variant="filled" onClick={() => setChoice(null)}>
                  <RotateCcw size={17} />
                  Try again
                </Button>
              )}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
