"use client";

import { useState } from "react";
import { directCalls, type RolePath } from "@/lib/roleplay";
import { Brand } from "./brand";
import { LiveRoleplay } from "./live-roleplay";
import { LanguagePicker, PathLocale, useLocale } from "./locale";
import styles from "./direct-voice.module.css";

export function DirectVoice({ skill }: { skill: RolePath["skill"] }) {
  const { locale } = useLocale();
  const call = directCalls(locale)[skill];
  const [inCall, setInCall] = useState(false);
  const practice = (
    <div className={"journey " + styles.page}>
      <header>
        <div className="site-bar wrap">
          <Brand />
          {skill === "sales" && <LanguagePicker disabled={inCall} />}
        </div>
      </header>
      <LiveRoleplay key={skill + ":" + call.language} profile={call} lesson={call.lesson}
        direct onCallActiveChange={setInCall} />
    </div>
  );
  return skill === "communication" ? <PathLocale locale="en" supportLocale={locale}>{practice}</PathLocale> : practice;
}
