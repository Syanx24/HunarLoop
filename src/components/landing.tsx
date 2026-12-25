"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, ArrowUpRight, CirclePlay, Plus } from "lucide-react";
import { account } from "@/lib/account-client";
import { Brand } from "./brand";
import { Companion } from "./companion";
import { SkillArt, skills } from "./skills";

const steps = [
  [
    "Choose a skill",
    "Choose a skill and a language for your first three lessons. Set a daily practice goal.",
  ],
  [
    "Take on a task",
    "Search an array, test a prediction, give a team update or help a customer choose a plan.",
  ],
  [
    "See what changes",
    "See the effect of your choice, use the feedback and try a different approach.",
  ],
];
const questions = [
  [
    "Can I try a lesson before signing up?",
    "Yes. Open the customer support demo and choose a sample reply to see how a customer might react.",
  ],
  [
    "Do I need experience?",
    "You can start from scratch. Each task gives you the context and a small decision to make. You can retry as often as you like.",
  ],
  [
    "Can I switch skills later?",
    "Yes. Choose Change skill on My path. Each skill and language has its own progress, so you can always pick up where you left off.",
  ],
  [
    "Do I need a microphone?",
    "No. All four skills have an option you can complete without speaking. With live voice enabled, the customer support scenario also lets you practise aloud.",
  ],
];

export function Landing() {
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
    <div className="journey">
      <header>
        <div className="site-bar wrap">
          <Brand />
          <nav aria-label="Main">
            <a href="#skills">Skills</a>
            <a href="#how">How it works</a>
            <a href="#faq">FAQ</a>
          </nav>
          <div className="access">
            {!signedIn && <Link href="/login">Log in</Link>}
            <Link className="pill" href={start}>
              {signedIn ? "My path" : "Sign up"}{" "}
              <ArrowRight size={17} aria-hidden />
            </Link>
          </div>
        </div>
      </header>
      <main className="landing-main">
        <section className="hero wrap">
          <div className="hero-copy">
            <h1>
              Learn a skill.
              <br />
              <em>Put it to work.</em>
            </h1>
            <p>
              From algorithms to sales, build skills you can use at work with
              short, hands-on challenges.
            </p>
            <div className="hero-actions">
              <Link className="pill" href={start}>
                {signedIn ? "Go to my path" : "Start learning"}
                <ArrowRight size={20} aria-hidden />
              </Link>
              <Link className="demo-link" href="/practice">
                <CirclePlay size={24} strokeWidth={1.7} aria-hidden />
                Try a demo
              </Link>
            </div>
          </div>
          <Image
            className="hero-art"
            src="/skate.svg"
            alt=""
            width={600}
            height={480}
            preload
          />
        </section>
        <section id="skills" className="skills-section wrap">
          <h2>What do you want to learn?</h2>
          <div className="skill-cards">
            {skills.map((s) => (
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
                <span>{s.task}</span>
              </Link>
            ))}
          </div>
        </section>
        <section className="how-section" id="how">
          <div className="wrap">
            <h2>How it works</h2>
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
          <h2>Common questions</h2>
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
          {signedIn ? "My path" : "Start learning"}{" "}
          <ArrowRight size={17} aria-hidden />
        </Link>
      </footer>
    </div>
  );
}
