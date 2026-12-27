"use client";

import { useEffect, useRef } from "react";

// The layer stays mounted across routes. Only decorative shapes live here.
export function Interactions() {
  const layer = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = layer.current!;
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    function clear() {
      root.replaceChildren();
    }
    function burst(target: Element, large: boolean) {
      if (preference.matches || target.closest("dialog") || !target.isConnected)
        return;
      const box = target.getBoundingClientRect();
      if (!box.width || !box.height) return;
      const origin = target.querySelector(
        ".picked,.card-arrow,.symbol,svg:last-child",
      );
      const icon = origin?.getBoundingClientRect();
      const x =
        icon?.width && icon.width < 54
          ? icon.left + icon.width / 2
          : box.right - Math.min(20, box.width / 3);
      const y =
        icon?.width && icon.width < 54
          ? icon.top + icon.height / 2
          : box.top + box.height / 2;
      const group = document.createElement("span");
      group.className = "shape-pop";
      group.style.left = x + "px";
      group.style.top = y + "px";
      const count = large ? 8 : 5;
      for (let i = 0; i < count; i++) {
        const dot = document.createElement("i");
        const radians = (i / count) * Math.PI * 2 - 0.35;
        const radius = (large ? 53 : 31) + (i % 3) * 7;
        dot.style.setProperty(
          "--dx",
          Math.round(Math.cos(radians) * radius) + "px",
        );
        dot.style.setProperty(
          "--dy",
          Math.round(Math.sin(radians) * radius) + "px",
        );
        dot.style.setProperty("--turn", (i % 2 ? 95 : -110) + "deg");
        group.append(dot);
      }
      while (root.childElementCount >= 3) root.firstElementChild?.remove();
      root.append(group);
      group.addEventListener("animationend", (e) => {
        if (e.target === group) group.remove();
      });
      group.addEventListener("animationcancel", (e) => {
        if (e.target === group) group.remove();
      });
    }
    // Some touch browsers defer :active until the finger lifts.
    let pressedBack: Element | null = null;
    function releaseBack() {
      pressedBack?.removeAttribute("data-pressed");
      pressedBack = null;
    }
    function pressBack(event: PointerEvent) {
      if (event.pointerType === "mouse" || !event.isPrimary || !(event.target instanceof Element)) return;
      releaseBack();
      pressedBack = event.target.closest(".round-back:not(:disabled), .back-link:enabled");
      pressedBack?.setAttribute("data-pressed", "");
    }
    function click(event: MouseEvent) {
      if (!(event.target instanceof Element)) return;
      const target = event.target.closest('button:enabled:not([aria-disabled="true"]), a[href], summary');
      if (!target || target.matches(".logo, .site-bar nav a, .round-back, .back-link, [data-skill-guide]") || event.button !== 0 || event.metaKey || event.ctrlKey)
        return;
      burst(target, target.matches(".pill,.filled,.skill-card,.mic"));
    }
    function change(event: Event) {
      const target = event.target;
      if (target instanceof HTMLInputElement && target.type === "radio")
        burst(target.closest("label") ?? target, true);
      else if (target instanceof HTMLSelectElement)
        burst(target.closest("label") ?? target, false);
    }
    document.addEventListener("pointerdown", pressBack, true);
    document.addEventListener("pointerup", releaseBack, true);
    document.addEventListener("pointercancel", releaseBack, true);
    window.addEventListener("blur", releaseBack);
    document.addEventListener("click", click, true);
    document.addEventListener("change", change, true);
    preference.addEventListener("change", clear);
    return () => {
      releaseBack();
      document.removeEventListener("pointerdown", pressBack, true);
      document.removeEventListener("pointerup", releaseBack, true);
      document.removeEventListener("pointercancel", releaseBack, true);
      window.removeEventListener("blur", releaseBack);
      document.removeEventListener("click", click, true);
      document.removeEventListener("change", change, true);
      preference.removeEventListener("change", clear);
      clear();
    };
  }, []);
  return <div aria-hidden="true" className="motion-layer" ref={layer} />;
}
