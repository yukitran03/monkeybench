"use client";

import { useTheme } from "next-themes";
import type { ReactNode } from "react";
import CountUp from "./rb/CountUp";
import DecryptedText from "./rb/DecryptedText";
import LogoLoop from "./rb/LogoLoop";
import ShinyText from "./rb/ShinyText";
import SpotlightCard from "./rb/SpotlightCard";

/** The headline, decoded letter by letter once it scrolls into view. */
export function Headline({ text }: { text: string }) {
  return (
    <DecryptedText
      text={text}
      animateOn="view"
      sequential
      revealDirection="start"
      speed={38}
      characters="0123456789.#%"
      encryptedClassName="text-brand"
    />
  );
}

export function Count({ to }: { to: number }) {
  return <CountUp to={to} duration={1.4} separator="," trigger="view" />;
}

export function LiveBadge({ live }: { live: boolean }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-brand-line bg-brand-soft px-3 py-1 text-xs font-semibold">
      <span
        className={`size-2 rounded-full ${live ? "bg-brand ring-4 ring-brand/20" : "bg-ink-3"}`}
      />
      {live ? (
        <ShinyText
          text="Live on Solana devnet"
          color="var(--mb-brand-dark)"
          shineColor="var(--mb-brand)"
          speed={3}
        />
      ) : (
        <span className="text-ink-2">Benchmark on Solana devnet</span>
      )}
    </span>
  );
}

export interface TokenLogo {
  src: string;
  alt: string;
  title: string;
  href: string;
}

/** This hour's tokens, sliding past. */
export function TokenStrip({ logos }: { logos: TokenLogo[] }) {
  return (
    <LogoLoop
      logos={logos}
      speed={40}
      logoHeight={28}
      gap={40}
      pauseOnHover
      fadeOut
      fadeOutColor="var(--background)"
      ariaLabel="This hour's tokens"
    />
  );
}

/** A card that lights up under the pointer, in the current theme. */
export function StepCard({ children }: { children: ReactNode }) {
  const { resolvedTheme } = useTheme();
  return (
    <SpotlightCard
      className="h-full rounded-2xl border border-line bg-surface p-5"
      spotlightColor="rgba(15, 138, 82, 0.16)"
      theme={resolvedTheme === "dark" ? "dark" : "light"}
    >
      {children}
    </SpotlightCard>
  );
}
