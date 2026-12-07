import { Attribution } from "./attribution";

/** Data attribution, where the calls are sealed, and what Monkeybench is not. */
export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-line">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-8 gap-y-3 px-6 py-6 text-xs text-ink-3">
        <Attribution />
        <span className="inline-flex items-center gap-2 text-ink-2">
          <img src="/brand/solana.png" alt="Solana" className="size-4" />
          Calls sealed on Solana devnet
        </span>
        <span>Monkeybench measures calls. It is not financial advice.</span>
      </div>
    </footer>
  );
}
