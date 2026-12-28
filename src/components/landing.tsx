"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowRight, ArrowUpRight, Plus } from "lucide-react";
import { account } from "@/lib/account-client";
import { Brand } from "./brand";
import { Companion } from "./companion";
import { SkillArt, skillCards } from "./skills";
import { LanguagePicker, useLocale } from "./locale";
import { LanguageMap } from "./language-map";
import { useLandingReveals } from "./landing-motion";
import motion from "./landing-motion.module.css";
import { landingText } from "@/lib/entry-landing";
import { aboutText } from "@/lib/about";
import { SupportButton } from "./support";
import styles from "./entry.module.css";

const AboutDialog = dynamic(() => import("./about-dialog"));
const sections = ["skills", "how", "faq"] as const;
type Section = (typeof sections)[number];

function SectionNav({ signedIn, onAbout }: {
  signedIn: boolean;
  onAbout: (button: HTMLButtonElement) => void;
}) {
  const { locale } = useLocale();
  const t = landingText[locale];
  const menu = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState<Section>();
  const [preview, setPreview] = useState<Section | "about">();
  const [destination, setDestination] = useState<Section>();
  const selected = destination ?? current;
  const highlighted = preview ?? selected;

  useEffect(() => {
    if (!open) return;
    const mobile = window.matchMedia("(max-width: 700px)");
    function close() {
      setOpen(false);
      setPreview(undefined);
    }
    function outside(event: Event) {
      if (event.target instanceof Node && !menu.current?.contains(event.target) &&
          !toggle.current?.contains(event.target)) close();
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      close();
      toggle.current?.focus({ preventScroll: true });
    }
    mobile.addEventListener("change", close);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      mobile.removeEventListener("change", close);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  // Keep the clicked link selected as native scrolling passes intermediate sections.
  useEffect(() => {
    if (!destination) return;
    const release = (event?: Event) => {
      // A native anchor click also emits popstate before scrolling begins.
      if (event?.type === "popstate" && window.location.hash === "#" + destination) return;
      setDestination(undefined);
    };
    const events = ["scrollend", "wheel", "touchstart", "keydown", "popstate"];
    events.forEach((event) => window.addEventListener(event, release, { passive: true }));

    // Older browsers need a fallback. A slow frame during scroll is not a scrollend.
    let timer: number;
    function settle() {
      window.clearTimeout(timer);
      timer = window.setTimeout(release, 450);
    }
    if (!("onscrollend" in document)) {
      settle();
      window.addEventListener("scroll", settle, { passive: true });
    }
    return () => {
      events.forEach((event) => window.removeEventListener(event, release));
      window.clearTimeout(timer);
      window.removeEventListener("scroll", settle);
    };
  }, [destination]);

  useEffect(() => {
    const header = menu.current!.closest("header")!;
    const targets = sections.map((id) => document.getElementById(id)!);
    function sync() {
      const height = header.offsetHeight;
      const marker = height + (window.innerHeight - height) * 0.28;
      const index = targets.findLastIndex((el) => el.getBoundingClientRect().top <= marker);
      const bottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
      header.toggleAttribute("data-scrolled", window.scrollY > 2);
      if (window.scrollY <= 2) return setCurrent(undefined);
      // On tall screens two anchor destinations can share the last scroll position.
      if (bottom) {
        const selected = targets.findIndex((el) =>
          "#" + el.id === window.location.hash && el.getBoundingClientRect().top >= height - 1
        );
        return setCurrent(sections[selected] ?? "faq");
      }
      setCurrent(sections[index]);
    }
    function measure() {
      header.parentElement!.style.setProperty("--bar-height", header.offsetHeight + "px");
      sync();
    }
    const observer = new ResizeObserver(measure);
    observer.observe(header);
    targets.forEach((section) => observer.observe(section));
    measure();
    window.addEventListener("scroll", sync, { passive: true });
    window.addEventListener("resize", measure);
    window.addEventListener("hashchange", sync);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", sync);
      window.removeEventListener("resize", measure);
      window.removeEventListener("hashchange", sync);
    };
  }, []);

  // One line slides between links, tracking their actual translated widths.
  useLayoutEffect(() => {
    const nav = menu.current!;
    if (!highlighted) return;
    const link = nav.querySelector<HTMLElement>(`[data-nav="${highlighted}"]`)!;
    function align() {
      nav.style.setProperty("--line-x", link.offsetLeft + "px");
      nav.style.setProperty("--line-width", link.offsetWidth + "px");
    }
    align();
    const observer = new ResizeObserver(align);
    observer.observe(nav);
    observer.observe(link);
    return () => observer.disconnect();
  }, [highlighted, locale]);

  const links = (
    <nav ref={menu} id="landing-sections" aria-label={t.main} className={styles.sections}
      data-highlight={highlighted}
      onPointerLeave={() => setPreview(undefined)}
      onWheel={() => setPreview(undefined)}
      onBlur={() => setPreview(undefined)}>
      {sections.map((id) => (
        <a key={id} data-nav={id} href={"#" + id} aria-current={selected === id ? "location" : undefined}
          onClick={(event) => {
            if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
            setOpen(false);
            setDestination(id);
            setPreview(undefined);
          }}
          onPointerEnter={(event) => {
            if (event.pointerType === "mouse") setPreview(id);
          }}
          onFocus={(event) => {
            if (event.currentTarget.matches(":focus-visible")) setPreview(id);
          }}>
          {t[id]}
        </a>
      ))}
      <button type="button" data-nav="about" aria-haspopup="dialog"
        onClick={(event) => {
          onAbout(open && toggle.current ? toggle.current : event.currentTarget);
          setOpen(false);
          setPreview(undefined);
        }}
        onPointerEnter={(event) => {
          if (event.pointerType === "mouse") setPreview("about");
        }}
        onFocus={(event) => {
          if (event.currentTarget.matches(":focus-visible")) setPreview("about");
        }}>
        {aboutText[locale].nav}
      </button>
      {!signedIn && (
        <Link className={styles.menuLogin} href="/login" onClick={() => setOpen(false)}>
          {t.login}
        </Link>
      )}
    </nav>
  );

  return (
    <>
      <button ref={toggle} type="button" className={styles.menuToggle}
        aria-label={locale === "en" ? "Main menu" : t.main}
        aria-expanded={open} aria-controls="landing-sections"
        onClick={() => setOpen(!open)}>
        <span aria-hidden />
        <span aria-hidden />
        <span aria-hidden />
      </button>
      {links}
    </>
  );
}

export function Landing() {
  const page = useLandingReveals();
  const { locale } = useLocale();
  const t = landingText[locale];
  const [beforeHeart, afterHeart] = t.dedication.split("❤️");
  const steps = [t.pathStep, t.listenStep, t.tryStep];
  const shapes = ["sun", "loop", "berry"] as const;
  const questions = [t.firstQuestion, t.secondQuestion, t.thirdQuestion, t.fourthQuestion];
  const [signedIn, setSignedIn] = useState(false);
  const [aboutButton, setAboutButton] = useState<HTMLButtonElement | null>(null);
  useEffect(() => {
    const ctrl = new AbortController();
    account(undefined, ctrl.signal)
      .then((profile) => setSignedIn(!!profile))
      .catch(() => {});
    return () => ctrl.abort();
  }, []);
  const start = signedIn ? "/learn" : "/signup";
  return (
    <div ref={page} className={`journey ${styles.page} ${motion.landing}`} data-entry-locale={locale}>
      <header className={styles.landingHeader}>
        <div className="site-bar wrap">
          <Brand animateOnMount />
          <SectionNav signedIn={signedIn} onAbout={setAboutButton} />
          <div className="access">
            <LanguagePicker />
            {!signedIn && <Link className={styles.headerLogin} href="/login">{t.login}</Link>}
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
              <span className={motion.headline}>
                {t.heading}
                <br />
                <em>{t.tagline}</em>
              </span>
            </h1>
            <p>{t.pitch}</p>
            <div className="hero-actions">
              <Link className="pill" href={start}>
                {signedIn ? t.goPath : t.start}
                <ArrowRight size={20} aria-hidden />
              </Link>
            </div>
          </div>
          <picture className="hero-visual">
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
        <LanguageMap />
        <section className="how-section wrap" id="how">
          <div className="wrap">
            <h2>{t.how}</h2>
            <ol>
              {steps.map(([title, detail], i) => (
                <li key={shapes[i]}>
                  <span aria-hidden>
                    <Companion shape={shapes[i]} />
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
            {questions.map(([question, answer], index) => (
              <details name="landing-faq" key={index}>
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
        <div className="footer-note">
          <strong>{beforeHeart}<span className={motion.heart}>❤️</span>{afterHeart}</strong>
          <span className="build-status">{t.buildStatus}</span>
          <SupportButton variant="contact" />
        </div>
        <Link href={start}>
          {signedIn ? t.myPath : t.start}{" "}
          <ArrowRight size={17} aria-hidden />
        </Link>
      </footer>
      {aboutButton && (
        <AboutDialog onClose={() => {
          aboutButton.focus({ preventScroll: true });
          setAboutButton(null);
        }} />
      )}
    </div>
  );
}
