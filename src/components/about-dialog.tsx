import Image from "next/image";
import { BadgeCheck, Headphones, MessagesSquare, Mic, X } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { aboutStory } from "@/lib/about-story";
import { aboutText } from "@/lib/about";
import { htmlLanguage } from "@/lib/languages";
import { Companion } from "./companion";
import { LoopMark } from "./loop-mark";
import { HostCharacter } from "./host-character";
import { useLocale } from "./locale";
import s from "./about-dialog.module.css";

const products = [
  { Icon: Headphones, key: "listen" },
  { Icon: Mic, key: "speak" },
  { Icon: MessagesSquare, key: "respond" },
  { Icon: BadgeCheck, key: "prism" },
] as const;

const team = aboutText.en;
const people = [
  { name: "Sayan Bhattacharjee", host: "Sayan", role: "Developer", photo: "/sayan.png" },
  { name: "Parthika Ray", host: "Parthi", role: "UI & Design", photo: "/parthika.png" },
] as const;

// These are marks only. There are no public profile links yet.
function SocialMarks() {
  return (
    <div className={s.socials}>
      <svg role="img" aria-label="GitHub" viewBox="0 0 24 24" fill="currentColor">
        <path d="M12 .7a11.6 11.6 0 0 0-3.67 22.6c.58.11.79-.25.79-.56v-2.17c-3.23.7-3.91-1.38-3.91-1.38-.52-1.34-1.29-1.7-1.29-1.7-1.05-.72.08-.71.08-.71 1.17.08 1.78 1.2 1.78 1.2 1.03 1.77 2.71 1.26 3.37.96.1-.75.41-1.26.74-1.55-2.57-.29-5.28-1.29-5.28-5.73 0-1.27.45-2.31 1.19-3.12-.12-.29-.52-1.47.11-3.07 0 0 .98-.31 3.2 1.19a11.1 11.1 0 0 1 5.81 0c2.22-1.5 3.19-1.19 3.19-1.19.63 1.6.23 2.78.11 3.07a4.49 4.49 0 0 1 1.19 3.12c0 4.45-2.71 5.43-5.3 5.72.42.36.79 1.07.79 2.16v3.2c0 .31.21.68.8.56A11.6 11.6 0 0 0 12 .7Z" />
      </svg>
      <svg role="img" aria-label="LinkedIn" viewBox="0 0 24 24" fill="currentColor">
        <path fillRule="evenodd" d="M3 1h18q2 0 2 2v18q0 2-2 2H3q-2 0-2-2V3q0-2 2-2ZM6.1 4.25a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 0 0 0-3.8ZM4.5 9.6v10h3.25v-10Zm5.4 0v10h3.2v-5c0-1.65.57-2.45 1.85-2.45 1.4 0 1.65 1 1.65 2.48v4.97h3.2v-5.55c0-3.13-1.03-4.72-3.63-4.72-1.52 0-2.62.84-3.12 1.65V9.6Z" />
      </svg>
      <svg role="img" aria-label="Instagram" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3">
        <rect x="2" y="2" width="20" height="20" rx="6" />
        <circle cx="12" cy="12" r="4.65" />
        <circle cx="18" cy="6.2" r="1.35" stroke="none" fill="currentColor" />
      </svg>
    </div>
  );
}

function Profile({ person }: { person: (typeof people)[number] }) {
  const [flipped, setFlipped] = useState(false);

  return (
    <article className={s.profile} data-person={person.host}>
      <button
        type="button"
        className={s.portrait}
        aria-label={person.name + " · " + team.mascot}
        aria-pressed={flipped}
        onPointerEnter={(e) => { if (e.pointerType === "mouse") setFlipped(true); }}
        onPointerLeave={(e) => { if (e.pointerType === "mouse") setFlipped(false); }}
        onClick={() => setFlipped((value) => !value)}
        onBlur={() => setFlipped(false)}
      >
        <span className={s.disc}>
          <span className={s.photo}>
            <Image src={person.photo} alt={person.name} fill sizes="(max-width: 640px) 33vw, 188px" />
          </span>
          <span className={s.mascot}>
            <HostCharacter name={person.host} waving={flipped} />
          </span>
        </span>
      </button>
      <h3 lang="en">{person.name}</h3>
      <strong lang="en">{person.role}</strong>
      <p>{team.course}</p>
      <p>{team.batch}</p>
      <SocialMarks />
    </article>
  );
}

export default function AboutDialog({ onClose }: { onClose: () => void }) {
  const { locale } = useLocale();
  const copy = aboutText[locale];
  const story = aboutStory[locale];
  const dialog = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    dialog.current?.showModal();
  }, []);

  return (
    <dialog ref={dialog} className={s.dialog} lang={htmlLanguage(locale)}
      aria-labelledby="about-name about-heading"
      onClose={onClose}
      onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
      <div className={s.content}>
        <div className={s.bar}>
          <span id="about-name"><LoopMark width={36} />{story.brand}</span>
          <button type="button" className={s.close} aria-label={copy.close} onClick={() => dialog.current?.close()}>
            <X aria-hidden size={21} />
          </button>
        </div>
        <section className={s.mission} aria-labelledby="about-heading">
          <div className={s.headline}>
            <h2 id="about-heading">{story.heading}</h2>
            <Companion shape="sun" />
          </div>
          <p>{story.mission}</p>
          <p>{story.practice}</p>
        </section>
        <section className={s.sarvam} aria-labelledby="sarvam-heading">
          <h2 id="sarvam-heading">{story.sarvam}</h2>
          <dl>
            {products.map(({ Icon, key }) => (
              <div key={key}>
                <dt><Icon size={20} aria-hidden />{story.productNames[key]}</dt>
                <dd>{story[key]}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section lang="en" aria-labelledby="team-heading">
          <h2 id="team-heading" className={s.teamTitle}>{team.title}</h2>
          <div className={s.team}>
            {people.map((person) => <Profile key={person.host} person={person} />)}
          </div>
        </section>
      </div>
    </dialog>
  );
}
