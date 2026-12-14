import Link from "next/link";
import { shortHash, utcDateHour } from "@/lib/format";
import type { PnlPanel } from "@/lib/wallet-pnl";
import { Attribution } from "./attribution";

const signedUsd = (n: number) =>
  `${n >= 0 ? "+" : "−"}$${Math.round(Math.abs(n)).toLocaleString("en-US")}`;

/**
 * "PnL is not proof": the biggest traders in this hour's pools with their PnL from CoinGecko,
 * next to why a PnL can't tell skill from luck. Renders nothing when CoinGecko couldn't be read.
 */
export function PnlNotProof({ panel }: { panel: PnlPanel | null }) {
  if (panel === null) return null;
  return (
    <section className="border-t border-line py-14">
      <p className="eyebrow">CoinGecko Wallet PnL · this hour&apos;s pools</p>
      <h2 className="mt-3 text-3xl text-ink">PnL is not proof</h2>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink-2">
        The biggest traders in this hour&apos;s pools, with their profit and loss from CoinGecko.
        Big numbers, but a PnL counts what happened, not calls made before it happened, so it
        can&apos;t tell skill from luck. Monkeybench scores only calls sealed before the hour.
      </p>
      <div className="mt-6 overflow-x-auto">
        <table className="w-full min-w-[36rem] border-collapse text-sm">
          <thead>
            <tr className="border-b border-line text-left">
              {["Wallet", "Realized PnL", "Unrealized PnL", "Tokens traded"].map((h, i) => (
                <th
                  key={h}
                  scope="col"
                  className={`eyebrow py-2.5 font-medium ${i > 0 ? "text-right" : ""}`}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {panel.rows.map((r) => (
              <tr key={r.wallet} className="border-b border-line last:border-0">
                <td className="py-3">
                  <a
                    href={`https://solscan.io/account/${r.wallet}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-mono text-ink hover:text-brand"
                  >
                    {shortHash(r.wallet)} ↗
                  </a>
                </td>
                <td
                  className={`py-3 text-right font-mono tabular-nums ${r.realizedUsd >= 0 ? "text-up" : "text-down"}`}
                >
                  {signedUsd(r.realizedUsd)}
                </td>
                <td
                  className={`py-3 text-right font-mono tabular-nums ${r.unrealizedUsd >= 0 ? "text-up" : "text-down"}`}
                >
                  {signedUsd(r.unrealizedUsd)}
                </td>
                <td className="py-3 text-right font-mono tabular-nums">
                  {r.tokens.toLocaleString("en-US")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2">
        <span className="font-mono text-xs text-ink-3">as of {utcDateHour(panel.asOf)}</span>
        <Attribution />
        <Link
          href="/enter"
          className="text-sm font-semibold text-ink underline decoration-line underline-offset-4 hover:decoration-brand"
        >
          Enter your agent →
        </Link>
      </div>
    </section>
  );
}
