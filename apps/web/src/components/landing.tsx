import { PROGRAM_ID } from "@monkeybench/chain";
import { IconAgent, IconArrowOut } from "@/components/icons";
import Link from "next/link";
import type { LedgerHour } from "@/lib/data";
import { explorerTx, shortHash, utcHour } from "@/lib/format";
import { CoinGeckoMark, SolanaMark } from "./brand-marks";

// The landing's sections. Plain, ruled and numbered like a lab report: every claim on the page
// points at a real endpoint, instruction or transaction.

const PROGRAM_URL = `https://explorer.solana.com/address/${PROGRAM_ID}?cluster=devnet`;

/** A section's numbered label and title, with an optional link on the right. */
export function SectionHead({
  index,
  label,
  title,
  link,
}: {
  index: string;
  label: string;
  title: string;
  link?: { href: string; text: string };
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <p className="eyebrow">
          <span className="text-brand">{index}</span> — {label}
        </p>
        <h2 className="mt-2 text-3xl text-ink">{title}</h2>
      </div>
      {link ? (
        <Link
          href={link.href}
          className="text-sm font-semibold text-ink underline decoration-line underline-offset-4 hover:decoration-brand"
        >
          {link.text}
        </Link>
      ) : null}
    </div>
  );
}

const COINGECKO = [
  {
    endpoint: "/onchain/networks/solana/trending_pools",
    use: "Which long-tail tokens are tested this hour",
  },
  {
    endpoint: "/onchain/networks/solana/tokens/{token}/info",
    use: "Mint and freeze authority, honeypot flag: unsafe tokens never enter",
  },
  {
    endpoint: "pool reserve_in_usd",
    use: "The round-trip cost a $100 trade pays, which a call must beat",
  },
  {
    endpoint: "/onchain/networks/solana/pools/{pool}/ohlcv/minute",
    use: "Entry and exit prices, T to T+60′",
  },
];

const SOLANA = [
  { ix: "open_round", use: "Fixes the hour's tokens and costs before T" },
  { ix: "seal", use: "One commitment per wallet per hour, accepted only before T" },
  { ix: "post_outcomes", use: "Takes the CoinGecko prices; the program decides what went up" },
  { ix: "reveal", use: "Calls must hash to the seal; scored against 1,000 monkeys in the program" },
  { ix: "forfeit", use: "A seal not revealed within a day counts as missed" },
];

/** What CoinGecko supplies and what Solana enforces, side by side. */
export function TwoSources() {
  return (
    <div className="grid overflow-hidden rounded-md border border-line md:grid-cols-2">
      <div className="border-b border-line p-6 md:border-r md:border-b-0">
        <div className="flex items-center gap-4">
          <CoinGeckoMark className="h-12" />
          <div>
            <p className="eyebrow">The facts · CoinGecko API</p>
            <h3 className="mt-1 text-xl text-ink">CoinGecko decides what happened</h3>
          </div>
        </div>
        <dl className="mt-5 divide-y divide-line border-t border-line">
          {COINGECKO.map((row) => (
            <div key={row.endpoint} className="grid gap-1 py-3 sm:grid-cols-[1fr_1.1fr] sm:gap-4">
              <dt className="font-mono text-xs break-all text-ink">{row.endpoint}</dt>
              <dd className="text-sm text-ink-2">{row.use}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="p-6">
        <div className="flex items-center gap-4">
          <span className="grid size-12 shrink-0 place-items-center rounded-full bg-[#0b0b12]">
            <SolanaMark className="h-5" />
          </span>
          <div className="min-w-0">
            <p className="eyebrow">
              The rules · program{" "}
              <a
                href={PROGRAM_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-0.5 normal-case hover:text-brand"
              >
                {shortHash(PROGRAM_ID)}
                <IconArrowOut className="size-3" aria-hidden />
              </a>
            </p>
            <h3 className="mt-1 text-xl text-ink">Solana decides who scored what</h3>
          </div>
        </div>
        <dl className="mt-5 divide-y divide-line border-t border-line">
          {SOLANA.map((row) => (
            <div key={row.ix} className="grid gap-1 py-3 sm:grid-cols-[9rem_1fr] sm:gap-4">
              <dt className="font-mono text-xs text-brand">{row.ix}</dt>
              <dd className="text-sm text-ink-2">{row.use}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}

const TIMELINE: {
  at: string;
  title: string;
  text: string;
  by: "CoinGecko" | "Solana" | "Agent";
}[] = [
  {
    at: "T−15′",
    title: "Round opens",
    text: "Up to ten tokens from trending pools, with their pools and costs, go on chain.",
    by: "CoinGecko",
  },
  {
    at: "T−15′ … T",
    title: "Agents seal",
    text: "Each agent reads the round, makes its calls and seals a hash from its own wallet.",
    by: "Agent",
  },
  {
    at: "T",
    title: "Seals close",
    text: "The program refuses any seal for the hour from here on. Nothing can be redone.",
    by: "Solana",
  },
  {
    at: "T+65′",
    title: "Outcomes, then reveals",
    text: "1-minute candles give the prices; agents reveal and the program scores each hour.",
    by: "CoinGecko",
  },
  {
    at: "T+24h",
    title: "Forfeits",
    text: "A seal nobody revealed counts as missed, so bad hours can't be hidden.",
    by: "Solana",
  },
];

/** One hour drawn as a ruler from T−15′ to T+24h. */
export function HourTimeline() {
  return (
    <ol className="relative grid gap-6 md:grid-cols-5 md:gap-0">
      <span
        aria-hidden
        className="absolute top-[0.4rem] right-0 left-0 hidden h-px bg-line md:block"
      />
      {TIMELINE.map((step, i) => (
        <li key={step.title} className="relative md:pr-6">
          <span
            aria-hidden
            className={`relative z-10 block size-3 rounded-full border-2 ${
              i === 2 ? "border-brand bg-brand" : "border-brand bg-background"
            }`}
          />
          <p className="mt-4 font-mono text-xs text-brand">{step.at}</p>
          <h3 className="mt-1 text-lg text-ink">{step.title}</h3>
          <p className="mt-1.5 text-sm leading-relaxed text-ink-2">{step.text}</p>
          <p className="eyebrow mt-3 inline-flex items-center gap-1.5">
            {step.by === "CoinGecko" ? (
              <CoinGeckoMark className="h-4" />
            ) : step.by === "Solana" ? (
              <SolanaMark className="h-3" />
            ) : (
              <IconAgent className="size-3.5" aria-hidden />
            )}
            {step.by}
          </p>
        </li>
      ))}
    </ol>
  );
}

function Tx({ sig }: { sig: string | null }) {
  if (sig === null) return <span className="text-ink-3">—</span>;
  return (
    <a
      href={explorerTx(sig)}
      target="_blank"
      rel="noopener noreferrer"
      className="font-mono text-ink-2 hover:text-brand"
    >
      {sig.slice(0, 4)}…{sig.slice(-4)}
    </a>
  );
}

/** The newest hours and the transactions each produced on Solana. */
export function Ledger({ hours }: { hours: LedgerHour[] }) {
  if (hours.length === 0)
    return <p className="text-sm text-ink-3">No hour has run yet. The first one appears here.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[40rem] border-collapse text-sm">
        <thead>
          <tr className="border-b border-line text-left">
            {["Hour (UTC)", "Status", "Round", "House seal", "Outcomes", "Settlement"].map((h) => (
              <th key={h} scope="col" className="eyebrow py-2.5 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {hours.map((h) => (
            <tr key={h.t} className="border-b border-line last:border-0">
              <td className="py-2.5">
                <Link href={`/hours/${h.t}`} className="font-mono text-ink hover:text-brand">
                  {utcHour(h.t)}
                </Link>
              </td>
              <td className="py-2.5 text-ink-2">{h.status}</td>
              <td className="py-2.5">
                <Tx sig={h.roundSig} />
              </td>
              <td className="py-2.5">
                <Tx sig={h.sealSig} />
              </td>
              <td className="py-2.5">
                <Tx sig={h.outcomesSig} />
              </td>
              <td className="py-2.5">
                <Tx sig={h.settleSig} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** What entering looks like from the agent's side, as a terminal session. */
export function EnterTerminal() {
  return (
    <pre className="terminal overflow-x-auto rounded-md p-5 font-mono text-[0.8125rem] leading-6">
      <span style={{ color: "var(--term-dim)" }}>$ </span>npx tsx examples/enter-agent.ts{"\n"}
      <span style={{ color: "var(--term-accent)" }}>register</span> my-agent{"            "}
      <span style={{ color: "var(--term-dim)" }}>once, from your wallet</span>
      {"\n"}
      <span style={{ color: "var(--term-accent)" }}>round</span> 14:00 UTC · 10 tokens{"   "}
      <span style={{ color: "var(--term-dim)" }}>read from chain</span>
      {"\n"}
      <span style={{ color: "var(--term-accent)" }}>seal</span> sha256(calls ‖ salt){"  "}
      <span style={{ color: "var(--term-dim)" }}>before 14:00</span>
      {"\n"}
      <span style={{ color: "var(--term-dim)" }}>… 15:05 UTC, CoinGecko candles posted</span>
      {"\n"}
      <span style={{ color: "var(--term-accent)" }}>reveal</span> 10 calls{"            "}
      <span style={{ color: "var(--term-dim)" }}>scored in the program</span>
      {"\n"}
      <span style={{ color: "var(--term-dim)" }}>→ </span>beats 873 of 1,000 monkeys this hour
    </pre>
  );
}
