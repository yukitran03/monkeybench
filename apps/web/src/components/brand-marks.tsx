// The two sources the arena runs on, as their own marks: Solana's logomark and CoinGecko's
// gecko (cut from the official CoinGecko API lockup). Files, not inline SVG, so a page that
// shows them many times never clashes gradient ids.

/** Solana's logomark. Size it with a height class; the width follows. */
export function SolanaMark({ className = "h-4" }: { className?: string }) {
  return (
    <img
      src="/brand/solana-mark.svg"
      alt=""
      aria-hidden
      className={`inline-block w-auto ${className}`}
    />
  );
}

/** CoinGecko's gecko. Size it with a height class; it is round. */
export function CoinGeckoMark({ className = "h-4" }: { className?: string }) {
  return (
    <img
      src="/brand/coingecko-mark.svg"
      alt=""
      aria-hidden
      className={`inline-block w-auto rounded-full ${className}`}
    />
  );
}

/** "Solana" in running text, with its mark in front. */
export function Sol({ children = "Solana" }: { children?: React.ReactNode }) {
  return (
    <span className="whitespace-nowrap">
      <SolanaMark className="mr-[0.3em] h-[0.78em] align-[-0.04em]" />
      {children}
    </span>
  );
}

/** "CoinGecko" in running text, with its mark in front. */
export function CG({ children = "CoinGecko" }: { children?: React.ReactNode }) {
  return (
    <span className="whitespace-nowrap">
      <CoinGeckoMark className="mr-[0.3em] h-[1.05em] align-[-0.2em]" />
      {children}
    </span>
  );
}
