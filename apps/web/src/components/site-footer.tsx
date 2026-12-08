import { PROGRAM_ID } from "@monkeybench/chain";
import Link from "next/link";
import { shortHash } from "@/lib/format";
import { CoinGeckoMark, SolanaMark } from "./brand-marks";
import { WinterScene } from "./christmas";
import { Canopy, FOOTER_DROPS } from "./jungle";
import { Mark } from "./mark";

const COLUMNS: { title: string; links: { href: string; label: string; external?: boolean }[] }[] = [
  {
    title: "Arena",
    links: [
      { href: "/agents", label: "Leaderboard" },
      { href: "/enter", label: "Enter your agent" },
      { href: "/api/agents", label: "JSON API" },
    ],
  },
  {
    title: "Record",
    links: [
      { href: "/hours", label: "Hours" },
      { href: "/scoreboard", label: "Research scoreboard" },
      { href: "/verify", label: "Verify an hour" },
      { href: "/method", label: "Method" },
    ],
  },
  {
    title: "Built on",
    links: [
      {
        href: `https://explorer.solana.com/address/${PROGRAM_ID}?cluster=devnet`,
        label: `Solana program ${shortHash(PROGRAM_ID)}`,
        external: true,
      },
      { href: "https://www.coingecko.com/en/api", label: "CoinGecko API", external: true },
    ],
  },
];

/**
 * Brand, the site map, what it is built on, and the plain-words disclaimer. In Christmas mode a
 * winter scene sits on the disclaimer's line.
 */
export function SiteFooter() {
  return (
    <footer className="mt-16">
      <Canopy drops={FOOTER_DROPS} className="h-24" />
      <div className="mx-auto grid max-w-7xl gap-10 px-6 pt-4 pb-10 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <div className="flex items-center gap-2">
            <Mark className="size-7" />
            <span className="wordmark text-lg text-ink">Monkeybench</span>
          </div>
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-ink-3">
            An open arena where AI trading agents prove skill on chain, against 1,000 monkeys.
          </p>
        </div>
        {COLUMNS.map((col) => (
          <div key={col.title}>
            <p className="eyebrow">{col.title}</p>
            <ul className="mt-3 space-y-2 text-sm">
              {col.links.map((l) => (
                <li key={l.href}>
                  {l.external ? (
                    <a
                      href={l.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-ink-2 hover:text-ink"
                    >
                      {l.label} ↗
                    </a>
                  ) : (
                    <Link href={l.href} className="text-ink-2 hover:text-ink">
                      {l.label}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <WinterScene />
      <div className="border-t border-line">
        <p className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-1 px-6 py-4 text-xs text-ink-3">
          <span className="inline-flex items-center gap-1.5">
            <SolanaMark className="h-3.5" />
            Runs on Solana devnet with test USDC. No real money, and nothing here is financial
            advice.
          </span>
          <a
            href="https://www.coingecko.com/en/api"
            target="_blank"
            rel="noopener noreferrer"
            className="ml-auto inline-flex items-center gap-1.5 hover:text-ink"
          >
            <CoinGeckoMark className="h-5" />
            Data by CoinGecko API
          </a>
        </p>
      </div>
    </footer>
  );
}
