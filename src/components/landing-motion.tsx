"use client";

import { useEffect, useRef } from "react";

// Leave the static page fully visible before hydration. Each entrance runs once,
// even when the visitor changes the page language or scrolls back up.
export function useLandingReveals() {
  const page = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const hero = page.current!.querySelector<HTMLElement>(".hero")!;
    return animateSkater(hero, hero.querySelector<HTMLElement>(".hero-visual")!);
  }, []);

  useEffect(() => {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.setAttribute("data-arrived", "");
        observer.unobserve(entry.target);
      }
    });
    page.current!.querySelectorAll(
      "#skills h2, .skill-card, [data-language-map], [data-language-map] [data-pair], " +
      "#how, #how li, #faq h2, #faq details, footer"
    ).forEach(node => observer.observe(node));
    return () => observer.disconnect();
  }, []);

  // Keep the blink cycle separate from the one-time entrance animations.
  useEffect(() => {
    const section = page.current!.querySelector<HTMLElement>("#how")!;
    return observeLandingVisibility(section, visible => {
      section.toggleAttribute("data-blinking", visible);
    });
  }, []);

  useEffect(() => {
    const footer = page.current!.querySelector("footer")!;
    return observeLandingVisibility(footer, visible => {
      footer.toggleAttribute("data-beating", visible);
    });
  }, []);
  return page;
}

// Ease towards the scroll position without re-rendering the landing page.
// The frame loop sleeps once the skateboard has coasted to its destination.
function animateSkater(hero: HTMLElement, art: HTMLElement) {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  let start = 0;
  let distance = 1;
  let progress = 0;
  let target = 0;
  let lastTime = 0;
  let frame = 0;

  function glide(now: number) {
    const elapsed = Math.max(0, now - lastTime);
    lastTime = now;
    progress += (target - progress) * (1 - Math.exp(-elapsed / 95));
    if (Math.abs(target - progress) < .001) progress = target;
    art.style.setProperty("--ride", progress.toFixed(4));
    frame = progress === target ? 0 : requestAnimationFrame(glide);
  }

  function scroll() {
    target = Math.min(1, Math.max(0, (window.scrollY - start) / distance));
    if (frame || target === progress) return;
    lastTime = performance.now();
    frame = requestAnimationFrame(glide);
  }

  function measure() {
    const bounds = art.getBoundingClientRect();
    // On short phones, wait for the skateboarder to appear below the copy.
    start = Math.max(0, bounds.top + window.scrollY - window.innerHeight + bounds.height * .25);
    distance = Math.max(1, Math.min(window.innerHeight * .55, (bounds.bottom + window.scrollY - start) * .6));
    scroll();
  }

  const size = new ResizeObserver(measure);
  function stop() {
    size.disconnect();
    window.removeEventListener("scroll", scroll);
    window.removeEventListener("resize", measure);
    cancelAnimationFrame(frame);
    frame = progress = target = 0;
    art.style.removeProperty("--ride");
  }
  function syncMotion() {
    if (reduced.matches) return stop();
    size.observe(hero);
    size.observe(art);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", scroll, { passive: true });
    measure();
  }
  syncMotion();
  reduced.addEventListener("change", syncMotion);
  return () => {
    reduced.removeEventListener("change", syncMotion);
    stop();
  };
}

// Count only the visible part of the page below the sticky header.
export function observeLandingVisibility(
  target: HTMLElement, update: (visible: boolean) => void, threshold = 0,
) {
  const header = target.closest(".journey")?.querySelector("header");
  let inView = false;
  function sync() {
    update(inView && !document.hidden);
  }

  let visibility: IntersectionObserver | undefined;
  function observe() {
    visibility?.disconnect();
    visibility = new IntersectionObserver(entries => {
      const entry = entries[entries.length - 1];
      inView = entry.isIntersecting && entry.intersectionRatio >= threshold;
      sync();
    }, { rootMargin: `-${header?.offsetHeight ?? 0}px 0px 0px`, threshold });
    visibility.observe(target);
  }
  const size = new ResizeObserver(observe);
  if (header) size.observe(header);
  else observe();
  document.addEventListener("visibilitychange", sync);
  return () => {
    size.disconnect();
    visibility?.disconnect();
    document.removeEventListener("visibilitychange", sync);
  };
}
