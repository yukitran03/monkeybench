import { Link } from "@heroui/react";

/** Brand, where it runs, and the data credit. */
export function SiteFooter() {
  return (
    <footer className="mt-20 border-t border-line">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-3 px-6 py-6 text-sm text-ink-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <img src="/brand/mark.svg" alt="" width={32} height={32} />
          <span className="text-base font-semibold text-ink">Monkeybench</span>
          <p className="inline-flex items-center gap-1.5">
            <img src="/brand/solana.png" alt="Solana" width={14} height={14} />
            Runs on Solana devnet. No real money is used, and nothing here is financial advice.
          </p>
        </div>
        <Link
          className="text-sm"
          href="https://www.coingecko.com/en/api"
          rel="noopener noreferrer"
          target="_blank"
        >
          Data by CoinGecko API
          <Link.Icon aria-hidden />
        </Link>
      </div>
    </footer>
  );
}
