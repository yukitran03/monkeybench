// Christmas mode's decorations: snow, a string of lights under the header, and a winter scene in
// the footer. They are always in the page but shown only under html.xmas (see globals.css), so
// nothing has to load or mount when a reader picks the mode, and a reader who already chose it
// sees them from the first paint. Decoration only: hidden from screen readers, and still for
// people who ask for less motion. Christmas mode is the dark palette, so the colours are fixed.

import type { CSSProperties } from "react";
import { flakes } from "@/lib/xmas";
import { Banana } from "./jungle";
import { Mark } from "./mark";

const RED = "#D63A3A";
const GOLD = "#F5CF5A";
const SNOW = "#E6EEF3";

const FLAKES = flakes(44);

/** Snow falling over every page, in front of the content but never in the way of a click. */
export function Snow() {
  return (
    <div aria-hidden className="xmas-only pointer-events-none fixed inset-0 z-30 overflow-hidden">
      {FLAKES.map((f, i) => (
        <span
          key={i}
          className="mb-flake"
          style={
            {
              left: `${f.x}%`,
              "--y": `${f.y}vh`,
              "--fall": `${f.fall}s`,
              "--wait": `${f.wait}s`,
              "--sway": `${f.sway}px`,
            } as CSSProperties
          }
        >
          <span style={{ width: f.size, height: f.size, opacity: f.opacity }} />
        </span>
      ))}
    </div>
  );
}

const BULBS = ["#FF5A5F", GOLD, "#5FE3A1", "#6CC4FF"];

/** A string of lights slung under the header, one bulb in each dip of the wire. */
export function Lights() {
  return (
    <div
      aria-hidden
      className="xmas-only pointer-events-none absolute inset-x-0 top-full h-6 overflow-hidden"
    >
      <span className="mb-wire absolute inset-x-0 top-0 h-3" />
      <div className="flex">
        {Array.from({ length: 64 }, (_, i) => (
          <span key={i} className="relative h-6 w-10 shrink-0">
            <span
              className="mb-bulb absolute top-1.5 left-1/2 -translate-x-1/2"
              style={
                {
                  "--bulb": BULBS[i % BULBS.length],
                  "--wait": `${-((i * 0.37) % 2.4).toFixed(2)}s`,
                } as CSSProperties
              }
            />
          </span>
        ))}
      </div>
    </div>
  );
}

/** A Christmas tree with a star and baubles, or a plain pine. Size it with a class. */
export function Tree({ className, plain = false }: { className: string; plain?: boolean }) {
  return (
    <svg viewBox="0 0 64 80" aria-hidden focusable="false" className={className}>
      <rect x="28" y="64" width="8" height="12" rx="1.5" fill="#7A4A2B" />
      {[
        ["M32 26L58 65Q32 71 6 65Z", "#0B6E41"],
        ["M32 15L51 47Q32 53 13 47Z", "#0F8A52"],
        ["M32 6L45 29Q32 34 19 29Z", "#1FAE66"],
      ].map(([d, c]) => (
        <path key={d} d={d} fill={c} stroke={c} strokeWidth="3" strokeLinejoin="round" />
      ))}
      {plain ? null : (
        <>
          <g fill="none" stroke={GOLD} strokeWidth="1.4" strokeLinecap="round">
            <path d="M17 43Q32 50 47 40" />
            <path d="M11 60Q32 68 54 57" />
          </g>
          {(
            [
              [26, 27, "#E0464B"],
              [38, 38, "#6CC4FF"],
              [22, 53, GOLD],
              [42, 56, "#E0464B"],
              [31, 44, "#E0464B"],
            ] as const
          ).map(([cx, cy, fill], i) => (
            <circle
              key={i}
              cx={cx}
              cy={cy}
              r="2.3"
              fill={fill}
              className="mb-glow"
              style={{ "--wait": `${-i * 0.6}s` } as CSSProperties}
            />
          ))}
          <path
            d="M32 .5l1.9 3.9 4.3.6-3.1 3 .7 4.3-3.8-2-3.8 2 .7-4.3-3.1-3 4.3-.6z"
            fill={GOLD}
          />
        </>
      )}
    </svg>
  );
}

/** A wrapped present: box, lid, ribbon and bow. */
export function Gift({
  box,
  lid,
  ribbon,
  className,
}: {
  box: string;
  lid: string;
  ribbon: string;
  className: string;
}) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden focusable="false" className={className}>
      <rect x="5" y="13" width="22" height="17" rx="2" fill={box} />
      <rect x="3" y="9" width="26" height="6" rx="1.5" fill={lid} />
      <rect x="14" y="9" width="4" height="21" fill={ribbon} />
      <path d="M16 9.5C13 4 7 3.5 7.5 7 8 9.5 12.5 10 16 9.5Z" fill={ribbon} />
      <path d="M16 9.5C19 4 25 3.5 24.5 7 24 9.5 19.5 10 16 9.5Z" fill={ribbon} />
    </svg>
  );
}

/** A snowman in a top hat and a red scarf. */
export function Snowman({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 40 56" aria-hidden focusable="false" className={className}>
      <path
        d="M9 34L2 27M31 34l7-7"
        stroke="#7A4A2B"
        strokeWidth="1.6"
        strokeLinecap="round"
        fill="none"
      />
      <circle cx="20" cy="43" r="12.5" fill="#EEF4F8" />
      <circle cx="20" cy="24" r="8.5" fill="#F7FAFC" />
      <rect x="12" y="14.5" width="16" height="2.4" rx="1" fill="#22302A" />
      <rect x="14.5" y="6" width="11" height="9.5" rx="1" fill="#22302A" />
      <rect x="14.5" y="12" width="11" height="2" fill={RED} />
      <circle cx="17" cy="22.5" r="1.1" fill="#2A1A10" />
      <circle cx="23" cy="22.5" r="1.1" fill="#2A1A10" />
      <path d="M20 25l6.5 1.3-6.5 1.1z" fill="#F08A24" />
      <path d="M11.5 30.5Q20 34.5 28.5 30.5v2.9Q20 37.4 11.5 33.4z" fill={RED} />
      <path d="M24 33l1.5 7 3-.6-1.6-6.8z" fill={RED} />
      <circle cx="20" cy="40" r="1.2" fill="#2A1A10" />
      <circle cx="20" cy="46" r="1.2" fill="#2A1A10" />
    </svg>
  );
}

/**
 * The footer's winter scene: a pine and a snowman on the left (from tablet width up, so the two
 * groups never meet on a phone); on the right our monkey in its Santa hat with a banana and
 * presents round a Christmas tree; a bank of snow in front of them all.
 */
export function WinterScene() {
  return (
    <div aria-hidden className="xmas-only pointer-events-none relative h-28 overflow-hidden">
      <div className="relative mx-auto h-full max-w-7xl px-6">
        <div className="absolute bottom-2 left-6 hidden items-end gap-4 sm:flex">
          <Tree plain className="h-16 w-[51px]" />
          <Snowman className="mb-1 h-[60px] w-[43px]" />
        </div>
        <div className="absolute right-6 bottom-2 flex items-end">
          <Mark className="mr-1 mb-2 size-10" />
          <Banana className="mb-2 size-7 rotate-[100deg]" />
          <Gift box={RED} lid="#E0464B" ribbon={GOLD} className="-mr-2 mb-1 size-11" />
          <Tree className="h-24 w-[77px]" />
          <Gift box={GOLD} lid="#F9DC7E" ribbon="#0F8A52" className="-ml-3 mb-1 size-9" />
          <Gift box="#3E7CB1" lid="#4C8FC6" ribbon="#FFFFFF" className="mb-1 size-10" />
        </div>
      </div>
      <svg
        viewBox="0 0 1200 40"
        preserveAspectRatio="none"
        className="absolute inset-x-0 bottom-0 h-8 w-full"
      >
        <path
          d="M0 40V20C120 8 240 8 360 15S600 28 720 17 960 6 1080 14 1180 20 1200 18V40Z"
          fill={SNOW}
        />
      </svg>
    </div>
  );
}
