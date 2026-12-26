"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, ArrowUpRight, CirclePlay, Plus } from "lucide-react";
import { account } from "@/lib/account-client";
import { Brand } from "./brand";
import { Companion } from "./companion";
import { SkillArt, skillCards } from "./skills";
import { LanguagePicker, useLocale } from "./locale";
import { landingText } from "@/lib/entry-landing";
import styles from "./entry.module.css";

export function Landing() {
  const { locale } = useLocale();
  const t = landingText[locale];
  const steps = [t.pathStep, t.listenStep, t.tryStep];
  const questions = [t.firstQuestion, t.secondQuestion, t.thirdQuestion, t.fourthQuestion];
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    const ctrl = new AbortController();
    account(undefined, ctrl.signal)
      .then((profile) => setSignedIn(!!profile))
      .catch(() => {});
    return () => ctrl.abort();
  }, []);
  const start = signedIn ? "/learn" : "/signup";
  return (
    <div className={"journey " + styles.page} data-entry-locale={locale}>
      <header>
        <div className="site-bar wrap">
          <Brand />
          <nav aria-label={t.main}>
            <a href="#skills">{t.skills}</a>
            <a href="#how">{t.how}</a>
            <a href="#faq">{t.faq}</a>
          </nav>
          <div className="access">
            <LanguagePicker />
            {!signedIn && <Link href="/login">{t.login}</Link>}
            <Link className="pill" href={start}>
              {signedIn ? t.myPath : t.signup}{" "}
              <ArrowRight size={17} aria-hidden />
            </Link>
          </div>
        </div>
      </header>
      <main className="landing-main">
        <section className="hero wrap">
          <div className="hero-copy">
            <h1>
              {t.heading}
              <br />
              <em>{t.tagline}</em>
            </h1>
            <p>{t.pitch}</p>
            <div className="hero-actions">
              <Link className="pill" href={start}>
                {signedIn ? t.goPath : t.start}
                <ArrowRight size={20} aria-hidden />
              </Link>
              <Link className="demo-link" href="/practice">
                <CirclePlay size={24} strokeWidth={1.7} aria-hidden />
                {t.demo}
              </Link>
            </div>
          </div>
          <picture className="contents">
            <source media="(prefers-reduced-motion: reduce)" srcSet="/skate-still.svg" />
            <Image className="hero-art" src="/skate.svg" alt="" width={600} height={480} preload />
          </picture>
        </section>
        <section id="skills" className="skills-section wrap">
          <h2>{t.question}</h2>
          <div className="skill-cards">
            {skillCards(locale).map((s) => (
              <Link
                key={s.id}
                className={"skill-card tone-" + s.id}
                href={start + "?skill=" + s.id}
              >
                <span className="card-arrow">
                  <ArrowUpRight size={19} aria-hidden />
                </span>
                <SkillArt skill={s.id} />
                <h3>{s.name}</h3>
                <span dir="auto">{s.task}</span>
              </Link>
            ))}
          </div>
        </section>
        <section className="how-section" id="how">
          <div className="wrap">
            <h2>{t.how}</h2>
            <ol>
              {steps.map(([title, detail], i) => (
                <li key={title}>
                  <span aria-hidden>
                    <Companion
                      shape={i === 0 ? "sun" : i === 1 ? "loop" : "berry"}
                    />
                  </span>
                  <h3>
                    {i + 1}. {title}
                  </h3>
                  <p>{detail}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>
        <section className="faq-section wrap" id="faq">
          <h2>{t.common}</h2>
          <div>
            {questions.map(([question, answer]) => (
              <details key={question}>
                <summary>
                  {question}
                  <Plus size={19} aria-hidden />
                </summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
      <footer className="wrap">
        <Brand />
        <Link href={start}>
          {signedIn ? t.myPath : t.start}{" "}
          <ArrowRight size={17} aria-hidden />
        </Link>
      </footer>
    </div>
  );
}
