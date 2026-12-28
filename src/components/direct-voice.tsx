"use client";

import Link from "next/link";
import { useState } from "react";
import { Headphones, MessagesSquare } from "lucide-react";
import { directCalls } from "@/lib/roleplay";
import { htmlLanguage, nativeNames } from "@/lib/languages";
import { skillLabels } from "@/lib/skill-locales";
import { Brand } from "./brand";
import { LiveRoleplay } from "./live-roleplay";
import { LanguagePicker, PathLocale, useLocale } from "./locale";
import styles from "./direct-voice.module.css";

type Calls = ReturnType<typeof directCalls>;
type Props = { skill: keyof Calls };

export function DirectVoice({ skill }: Props) {
  const { locale } = useLocale();
  const practice = <PracticeSession skill={skill} calls={directCalls(locale)} />;
  return skill === "communication" ? <PathLocale locale="en" supportLocale={locale}>{practice}</PathLocale> : practice;
}

function PracticeSession({ skill, calls }: Props & { calls: Calls }) {
  const { t, locale } = useLocale();
  const call = calls[skill];
  const [inCall, setInCall] = useState(false);
  return (
    <div className={"journey " + styles.page}>
      <header>
        <div className="site-bar wrap">
          <Brand />
          {skill === "sales" && <LanguagePicker disabled={inCall} />}
        </div>
        <div role="navigation" aria-label={t("Live practice")} className={styles.switcher}>
          {Object.values(calls).map((item) => (
            <Link key={item.skill} href={"/practice/" + item.skill}
              aria-current={item.skill === skill ? "page" : undefined}>
              {item.skill === "communication" ? <Headphones size={20} aria-hidden /> : <MessagesSquare size={20} aria-hidden />}
              <span>
                <strong>{locale === "en"
                  ? item.skill === "communication" ? "Communication" : "Sales"
                  : skillLabels[locale][item.skill][0]}</strong>
                <small lang={htmlLanguage(item.language)}>{nativeNames[item.language]}</small>
              </span>
            </Link>
          ))}
        </div>
      </header>
      <LiveRoleplay key={skill + ":" + call.language} profile={call} lesson={call.lesson}
        direct onCallActiveChange={setInCall} />
    </div>
  );
}
