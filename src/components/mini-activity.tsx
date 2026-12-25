"use client";

import { useId, useState } from "react";
import { ArrowRight, Check, ChevronRight, RotateCcw, Undo2 } from "lucide-react";
import type { Profile } from "@/lib/profile";
import { miniActivity, type MiniCard } from "@/lib/mini-activities";
import { miniCopy } from "@/lib/mini-copy";
import { Button } from "./ui/button";
import { useLocale } from "./locale";
import { ResultCompanion } from "./companion";
import { skillById, SkillArt, languageNames } from "./skills";
import styles from "./mini-activity.module.css";

type Props = {
  profile: Profile;
  step: number;
  onPass: () => void;
  onMistake: () => void;
  onComplete: () => void;
};

function Example({ card }: { card: MiniCard }) {
  return (
    <>
      {card.values && (
        <ol className={styles.values}>
          {card.values.map((value, i) => (
            <li key={i} data-lit={card.marks?.includes(i)}>
              <strong>{value}</strong>
              <small>{card.labels?.[i] ?? "[" + i + "]"}</small>
            </li>
          ))}
        </ol>
      )}
      {card.snippet && <pre><code>{card.snippet}</code></pre>}
      {card.quote && <blockquote lang={card.lang}>“{card.quote}”</blockquote>}
    </>
  );
}

function Task({ profile, step, onPass, onMistake, onComplete }: Props) {
  const { locale, t } = useLocale();
  const group = useId();
  const [selection, select] = useState<number[]>([]);
  const [checked, check] = useState(false);
  const course = skillById(profile.skill, locale)!;
  const lesson = Math.floor(step / 4);
  const [title, hint] = course.lessons[lesson];
  const at = step % 8;
  const card = miniActivity(profile, step, locale, hint);
  const { choices = [], answer = [] } = card;
  const demo = answer.length === 0;
  const multiple = answer.length > 1;
  const code = profile.skill === "dsa" || profile.skill === "aiml";
  const ready = selection.length === answer.length;
  const correct = ready && selection.every((item, i) => item === answer[i]);
  const kind = demo ? t("Quick lesson") : at === 7 ? t("Challenge") : multiple ? t("Activity") : t("Quiz");

  function submit() {
    if (demo) {
      onPass();
      onComplete();
    } else if (!checked) {
      if (!ready) return;
      check(true);
      if (correct) onPass();
      else onMistake();
    } else if (correct) {
      onComplete();
    } else {
      check(false);
      select([]);
    }
  }

  return (
    <section className={styles.frame} data-mini-step={step} data-demo={demo}>
      <div className={styles.lesson} data-skill={profile.skill}>
        <div className={styles.heading}>
          <div>
            <span className={styles.tag}>{kind} · {code ? languageNames[profile.language] : course.name}</span>
            <h1>{title}</h1>
          </div>
          <SkillArt skill={profile.skill} />
        </div>
        <p lang={profile.skill === "sales" ? card.lang : undefined}>{card.guide}</p>
        <Example card={card} />
        {demo && (
          <div className={styles.answer} lang={card.lang}>
            <ChevronRight aria-hidden size={22} />
            <strong>{card.proof}</strong>
          </div>
        )}
      </div>
      <div className={styles.station}>
        {!demo && (
          <fieldset disabled={checked}>
            <legend>{card.prompt}</legend>
            {multiple && (
              <div className={styles.slots}>
                <ol aria-live="polite" data-order={!card.slots}>
                  {answer.map((_, i) => (
                    <li
                      key={i}
                      lang={card.lang}
                      data-current={i === selection.length}
                      data-result={checked ? selection[i] === answer[i] : undefined}
                    >
                      <span>{i + 1}</span>
                      <div>
                        {card.slots && <small>{card.slots[i]}</small>}
                        <strong>{choices[selection[i]] ?? "___"}</strong>
                      </div>
                    </li>
                  ))}
                </ol>
                <button
                  type="button"
                  className={styles.undo}
                  aria-label={miniCopy[locale].remove}
                  title={miniCopy[locale].remove}
                  disabled={!selection.length}
                  onClick={() => select(selection.slice(0, -1))}
                >
                  <Undo2 size={18} aria-hidden />
                </button>
              </div>
            )}
            <div className={styles.options} data-pieces={multiple} lang={card.lang}>
              {choices.map((item, index) =>
                multiple ? (
                  <button
                    key={index}
                    type="button"
                    disabled={ready || selection.includes(index)}
                    data-used={selection.includes(index)}
                    onClick={() => select((prior) => [...prior, index])}
                  >
                    {item}
                  </button>
                ) : (
                  <label key={index}>
                    <input
                      type="radio"
                      name={group}
                      value={index}
                      checked={selection[0] === index}
                      onChange={() => select([index])}
                    />
                    {item}
                  </label>
                ),
              )}
            </div>
          </fieldset>
        )}
        <div role="status" aria-atomic="true">
          {checked && (
            <div className={styles.result} data-pass={correct}>
              <ResultCompanion passed={correct} />
              <div>
                <strong>{correct ? t("Correct") : t("One thing to fix")}</strong>
                <p lang={card.lang}>{card.proof}</p>
              </div>
            </div>
          )}
        </div>
        <Button variant="filled" disabled={!ready} onClick={submit}>
          {demo || (correct && checked) ? (
            <>{t("Continue")} <ArrowRight size={19} aria-hidden /></>
          ) : checked ? (
            <><RotateCcw size={17} aria-hidden /> {t("Try again")}</>
          ) : (
            <><Check size={18} aria-hidden /> {t("Check answer")}</>
          )}
        </Button>
      </div>
    </section>
  );
}

export function MiniActivity(props: Props) {
  return <Task {...props} key={props.profile.skill + "-" + props.step} />;
}
