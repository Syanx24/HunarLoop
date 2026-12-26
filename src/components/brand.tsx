"use client";

import Link from "next/link";
import { useId, type PointerEvent } from "react";
import { LoopMark } from "./loop-mark";
import styles from "./brand.module.css";

function drawBrand(event: PointerEvent<HTMLAnchorElement>) {
  const link = event.currentTarget;
  if (
    event.pointerType !== "mouse" || !link.closest("header") ||
    link.dataset.drawing || matchMedia("(prefers-reduced-motion: reduce)").matches
  ) return;

  // Leaving mid-stroke should neither cancel the sequence nor queue another one.
  link.dataset.drawing = link.querySelector("span")?.offsetWidth ? "word" : "icon";
  const animations = link.getAnimations({ subtree: true });
  void Promise.allSettled(animations.map((a) => a.finished)).then(() => {
    delete link.dataset.drawing;
  });
}

export function Brand() {
  const gradient = useId();
  return (
    <Link className={`logo ${styles.brand}`} href="/" aria-label="HunarLoop home" onPointerEnter={drawBrand}>
      <LoopMark />
      <span className={styles.word}>
        <span>Hunar</span><span>Loop</span>
        <svg className={styles.thread} viewBox="0 0 164 42" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id={gradient}>
              <stop offset=".44" stopColor="var(--teal)" />
              <stop offset=".6" stopColor="var(--rust)" />
            </linearGradient>
          </defs>
          <path d="M161 30C151 43 139 40 125 37S91 34 76 38S40 42 26 35C14 29 12 23 0 22"
            fill="none" stroke={`url(#${gradient})`} strokeLinecap="round" strokeWidth="4.5" pathLength={1} />
        </svg>
      </span>
    </Link>
  );
}
