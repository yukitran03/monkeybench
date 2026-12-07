"use client";

import { useEffect, useState } from "react";

/**
 * A number whose digits roll into place, each column a little after the one before. Other
 * characters (commas, slashes) stand still. With reduced motion the digits just appear.
 */
export function Roll({ text, className }: { text: string; className?: string }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  let column = 0;
  return (
    <span className={`tabular-nums ${className ?? ""}`} aria-label={text}>
      {[...text].map((ch, i) => {
        if (!/\d/.test(ch))
          return (
            <span key={i} aria-hidden>
              {ch}
            </span>
          );
        const wait = column++ * 60;
        return (
          <span key={i} className="roll-digit" aria-hidden>
            <span
              style={{
                transform: `translateY(-${shown ? Number(ch) : 0}em)`,
                ["--wait" as string]: `${wait}ms`,
              }}
            >
              {Array.from({ length: 10 }, (_, d) => (
                <span key={d} className="h-[1em]">
                  {d}
                </span>
              ))}
            </span>
          </span>
        );
      })}
    </span>
  );
}
