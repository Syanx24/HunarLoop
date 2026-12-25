import { useId, useRef, useState } from "react";
import { ArrowRight, Check, CircleHelp, RotateCcw, Send } from "lucide-react";
import { salesLesson } from "@/lib/sales";
import { LessonIntro } from "./lesson-intro";
import { ResultCompanion } from "./companion";
import { Button } from "./ui/button";
import styles from "./sales.module.css";

type SalesProps = {
  language: string;
  lesson: number;
  onPass?: () => void;
  onMistake?: () => void;
  onComplete: () => void;
};

export function Sales(props: SalesProps) {
  return <SalesConversation key={props.lesson} {...props} />;
}

function SalesConversation({
  language,
  lesson,
  onPass,
  onMistake,
  onComplete,
}: SalesProps) {
  const copy = salesLesson(language, lesson);
  const [asked, setAsked] = useState([false, false]);
  const [selected, select] = useState<number | null>(null);
  const [sent, setSent] = useState(false);
  const group = useId();
  const first = useRef<HTMLInputElement>(null);
  const ready = asked.every(Boolean);
  const done = sent && selected === copy.answer;

  function submit() {
    if (!ready || selected === null) return;
    if (done) return onComplete();
    if (sent) {
      setSent(false);
      select(null);
      first.current?.focus();
      return;
    }
    setSent(true);
    if (selected === copy.answer) onPass?.();
    else onMistake?.();
  }

  return (
    <section
      className={styles.lesson}
      data-sales-lesson={lesson}
      lang={copy.lang}
    >
      <LessonIntro
        skill="sales"
        topic={copy.topic}
        title={copy.title}
        prompt={copy.prompt}
      />
      <div className={styles.workspace}>
        <section className={styles.board}>
          <h2>{copy.shopkeeper}</h2>
          <blockquote>“{copy.opening}”</blockquote>
          <div className={styles.stack}>
            {copy.questions.map(([question, reply], i) => (
              <div key={i} className={styles.fact}>
                <button
                  type="button"
                  data-sales-question={i}
                  disabled={asked[i]}
                  aria-expanded={asked[i]}
                  onClick={() =>
                    setAsked((previous) =>
                      previous.map((shown, j) => shown || j === i),
                    )
                  }
                >
                  {asked[i] ? (
                    <Check size={18} aria-hidden />
                  ) : (
                    <CircleHelp size={18} aria-hidden />
                  )}
                  {question}
                </button>
                <div role="status">{asked[i] && <p>{reply}</p>}</div>
              </div>
            ))}
          </div>
          <dl className={styles.plans}>
            {copy.plans.map((limit, i) => (
              <div key={i}>
                <dt>{i === 0 ? "Basic" : "Pro"}</dt>
                <dd>{limit}</dd>
                <dd>{i === 0 ? "₹199" : "₹399"}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section className={styles.task}>
          <fieldset disabled={!ready || done}>
            <legend>{copy.choose}</legend>
            {!ready && <p className={styles.hint}>{copy.hint}</p>}
            <div className={styles.stack}>
              {copy.replies.map(([text], index) => (
                <label key={index} className={styles.option}>
                  <input
                    type="radio"
                    name={group}
                    value={index}
                    checked={selected === index}
                    ref={index === 0 ? first : undefined}
                    onChange={() => {
                      select(index);
                      setSent(false);
                    }}
                  />
                  <span>{text}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <div role="status" aria-atomic="true">
            {sent && selected !== null && (
              <div className={styles.feedback} data-pass={done}>
                <ResultCompanion passed={done} />
                <div>
                  <strong>{done ? copy.passed : copy.missed}</strong>
                  {done && <blockquote>“{copy.reaction}”</blockquote>}
                  <p>{copy.replies[selected][1]}</p>
                </div>
              </div>
            )}
          </div>
          <Button
            variant="filled"
            onClick={submit}
            disabled={!ready || selected === null}
          >
            {done ? (
              <>
                {copy.back} <ArrowRight size={18} aria-hidden />
              </>
            ) : sent ? (
              <>
                <RotateCcw size={17} aria-hidden /> {copy.retry}
              </>
            ) : (
              <>
                <Send size={17} aria-hidden /> {copy.send}
              </>
            )}
          </Button>
        </section>
      </div>
    </section>
  );
}
