// The jungle around the arena: lianas, vines that hang from them, and the things that hang from
// the vines (our monkey, a banana). Decoration only: hidden from screen readers, and still for
// people who ask for less motion. In Christmas mode the bare vines carry baubles and the monkey
// wears a hat.

import { Mark } from "./mark";

/** A banana, drawn in colour. Size it with a class. */
export function Banana({ className = "size-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden focusable="false" className={className}>
      <path
        d="M15.5 4.5C17.6 8.2 17.3 12.8 14.3 16 11.7 18.8 8 19.9 4.7 19.4c-.6-.1-.6-.9 0-1.1 3-1 5.6-2.9 7.3-5.6 1.6-2.5 2.2-5.3 1.9-7.9z"
        fill="var(--color-banana)"
        stroke="var(--color-bark)"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path
        d="M15.4 8.8c.1 2.9-1.3 5.6-3.9 7.6"
        fill="none"
        stroke="var(--color-bark)"
        strokeOpacity="0.45"
        strokeWidth="1"
        strokeLinecap="round"
      />
      <path d="M13.9 4.8l.3-1.9 1.6.3-.3 1.3z" fill="var(--color-bark)" />
      <circle cx="4.6" cy="18.85" r="0.7" fill="var(--color-bark)" />
    </svg>
  );
}

const BAUBLES = ["#E0464B", "#F5CF5A", "#4C8FC6", "#E6EEF3"];

/** A Christmas bauble, for the end of a vine. Shown only in Christmas mode. */
export function Bauble({ color, className = "" }: { color: string; className?: string }) {
  return (
    <svg
      viewBox="0 0 20 26"
      aria-hidden
      focusable="false"
      className={`xmas-only -mt-0.5 h-[26px] w-5 ${className}`}
    >
      <rect x="7" y="2" width="6" height="4.5" rx="1" fill="#D9B24A" />
      <circle cx="10" cy="16" r="9" fill={color} />
      <ellipse
        cx="6.8"
        cy="12.6"
        rx="2.6"
        ry="1.7"
        fill="#fff"
        opacity="0.5"
        transform="rotate(-30 6.8 12.6)"
      />
    </svg>
  );
}

/** A vine hanging straight down, `length` pixels long. */
function Vine({ length }: { length: number }) {
  return <span className="mb-vine-y block w-4 bg-brand/55" style={{ height: length }} />;
}

type Drop = {
  /** Where along the liana, in % of its width. */
  at: number;
  length: number;
  /** What hangs at the bottom, if anything. */
  holds?: "monkey" | "banana";
  wait: number;
};

/**
 * A liana slung along the top edge, with vines dropping from it. `drops` says where, how long,
 * and what hangs from each; each one sways on its own beat.
 */
export function Canopy({ drops, className = "" }: { drops: Drop[]; className?: string }) {
  return (
    <div aria-hidden className={`pointer-events-none relative ${className}`}>
      <span className="mb-vine absolute inset-x-0 top-0 h-4 bg-brand/45" />
      {drops.map((d, i) => (
        <span
          key={d.at}
          className="mb-swing absolute top-2 flex -translate-x-1/2 flex-col items-center"
          style={{ left: `${d.at}%`, ["--wait" as string]: `${d.wait}s` }}
        >
          <Vine length={d.length} />
          {d.holds === "monkey" ? (
            <Mark className="-mt-1 size-10" />
          ) : d.holds === "banana" ? (
            <Banana className="-mt-1 size-8 -rotate-[16deg]" />
          ) : (
            <Bauble color={BAUBLES[i % BAUBLES.length] ?? "#E0464B"} />
          )}
        </span>
      ))}
    </div>
  );
}

/** The footer's canopy: a liana over the site map, a few vines, our monkey and a banana. */
export const FOOTER_DROPS: Drop[] = [
  { at: 4, length: 34, wait: -1.2 },
  { at: 13, length: 58, holds: "banana", wait: -3.1 },
  { at: 24, length: 22, wait: -0.4 },
  { at: 47, length: 40, wait: -2.2 },
  { at: 71, length: 26, wait: -4.0 },
  { at: 83, length: 50, holds: "monkey", wait: -1.7 },
  { at: 95, length: 30, wait: -2.9 },
];
