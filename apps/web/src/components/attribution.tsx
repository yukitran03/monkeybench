/** CoinGecko attribution, as its brand guide asks: the official API logo, linked to the API page. */
export function Attribution({ className = "" }: { className?: string }) {
  return (
    <a
      href="https://www.coingecko.com/en/api"
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex items-center gap-2 text-xs text-ink-2 ${className}`}
    >
      Data powered by
      <img src="/brand/coingecko-api.svg" alt="CoinGecko API" className="h-5 w-auto dark:hidden" />
      {/* The same lockup with white letters (the gecko keeps its colours) for dark mode. */}
      <img
        src="/brand/coingecko-api-dark.svg"
        alt="CoinGecko API"
        className="hidden h-5 w-auto dark:inline"
      />
    </a>
  );
}
