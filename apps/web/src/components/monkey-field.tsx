"use client";

import { useEffect, useRef, useState } from "react";
import { monkeyGlyph, monkeyGlyphs, monkeyRng } from "@/lib/monkey-glyphs";

const COUNT = 1400;
/** How many glyphs a burst of pointer movement retypes: the monkeys never stop typing. */
const RETYPE = 40;

/**
 * Behind the hero: a field of what 1,000 monkeys type (▲, ▼, probabilities), seen only through
 * a soft circle that follows the pointer. Fills its parent, which must be positioned; never takes
 * a click. Only for a fine pointer that can hover, and not at all with reduced motion.
 */
export function MonkeyField() {
  const box = useRef<HTMLDivElement>(null);
  const [glyphs, setGlyphs] = useState<string[] | null>(null);

  useEffect(() => {
    const canHover = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!canHover || still) return;
    const seed = Math.floor(Math.random() * 2 ** 31);
    setGlyphs(monkeyGlyphs(seed, COUNT));
    const r = monkeyRng(seed ^ 0x5bd1e995);
    const el = box.current;
    const host = el?.parentElement;
    if (!el || !host) return;
    let frame = 0;
    let last = 0;
    const move = (e: PointerEvent) => {
      const rect = host.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        el.style.setProperty("--mx", `${x}px`);
        el.style.setProperty("--my", `${y}px`);
        el.dataset.on = "true";
        const now = performance.now();
        if (now - last > 120) {
          last = now;
          setGlyphs((g) => {
            if (g === null) return g;
            const next = g.slice();
            for (let i = 0; i < RETYPE; i++) next[Math.floor(r() * next.length)] = monkeyGlyph(r);
            return next;
          });
        }
      });
    };
    const leave = () => {
      el.dataset.on = "false";
    };
    host.addEventListener("pointermove", move);
    host.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(frame);
      host.removeEventListener("pointermove", move);
      host.removeEventListener("pointerleave", leave);
    };
  }, []);

  return (
    <div ref={box} aria-hidden className="monkey-field" data-on="false">
      {glyphs ? glyphs.join(" ") : null}
    </div>
  );
}
