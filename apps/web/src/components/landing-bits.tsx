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
      <img src="/brand/solana.png" alt="" width={14} height={14} />
      <ShinyText
        text={live ? "Live on Solana devnet" : "Sealed on Solana devnet"}
        color="var(--mb-brand-dark)"
        shineColor="var(--mb-brand)"
        speed={3}
      />
      {live ? <span className="size-1.5 rounded-full bg-brand ring-4 ring-brand/20" /> : null}
    </span>
  );
}

/** A hash that decodes into place once it scrolls into view, as a sealed value being revealed. */
export function HashText({ value }: { value: string }) {
  return (
    <DecryptedText
      text={value}
      animateOn="view"
      sequential
      revealDirection="start"
      speed={14}
      characters="0123456789abcdef"
      encryptedClassName="text-ink-3"
    />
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
