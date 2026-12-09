import Link from "next/link";
import { Pager } from "@/components/pager";
import type { BuyerDecision } from "@monkeybench/db";
import { loadBuyers, spendByVerdict, type BuyerSummary, type Spend } from "@/lib/buyers";
import { getRepo } from "@/lib/db";
import { fmtBrier, shortHash, utcDateHour } from "@/lib/format";
import { PAGE_SIZE, pageCount, pageParam, pageSlice } from "@/lib/pages";
import { Sol } from "@/components/brand-marks";

export const dynamic = "force-dynamic";

const explorer = (kind: "tx" | "address", id: string) =>
  `https://explorer.solana.com/${kind}/${id}?cluster=devnet`;

const ABOUT: Record<BuyerSummary["buyer"], { title: string; rule: string; wallet: string }> = {
  skeptic: {
    title: "Skeptic",
    rule: "Pays only for a team whose on-chain scorecard says Skilled. Refuses the rest and says why.",
    wallet: "5Vp6uyDgUo37a1GzJGt9axkExgZ9P45nr7wHFwWbYErA",
  },
  naive: {
    title: "Naive",
    rule: "Pays for every team, the way signals are bought today: no proof asked.",
    wallet: "9D2KQAyy6u8DHzjLXPtg2F893Ucow7D97eNbrD8Ddxve",
  },
};

const usdc = (x: number) => `${x.toFixed(2)} USDC`;

/** The two buyers' spending side by side, by what the chain said of each team that hour. */
function WhereTheMoneyWent({ decisions }: { decisions: readonly BuyerDecision[] }) {
  const rows = spendByVerdict(decisions);
  const unproven = rows
    .filter((r) => r.verdict !== "Skilled")
    .reduce((s, r) => ({ usdc: s.usdc + r.naive.usdc, n: s.n + r.naive.n }), { usdc: 0, n: 0 });
  const skeptic = rows.reduce((s, r) => s + r.skeptic.usdc, 0);
  const cell = (x: Spend) => (
    <>
      <span className="font-mono text-ink tabular-nums">{usdc(x.usdc)}</span>
      <span className="ml-2 text-xs text-ink-3 tabular-nums">
        {x.n} team-hour{x.n === 1 ? "" : "s"}
      </span>
    </>
  );
  return (
    <section className="mt-14">
      <h2 className="text-2xl text-ink">Where the money went</h2>
      <p className="mt-2 max-w-3xl text-ink-2">
        The naive buyer has paid <strong className="text-ink">{usdc(unproven.usdc)}</strong> for{" "}
        {unproven.n} team-hours the chain had not called Skilled. The skeptic has paid{" "}
        <strong className="text-ink">{usdc(skeptic)}</strong>
        {skeptic === 0 ? ": no team has earned it yet." : ", all of it to Skilled teams."}
      </p>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[34rem] border-collapse text-sm">
          <thead>
            <tr className="border-b border-line text-left">
              {["What the chain said that hour", "Naive paid", "Skeptic paid"].map((h) => (
                <th key={h} scope="col" className="eyebrow py-2.5 font-medium">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.verdict} className="border-b border-line">
                <th
                  scope="row"
                  className={`py-2.5 text-left font-semibold ${r.verdict === "Skilled" ? "text-brand" : "text-ink"}`}
                >
                  {r.verdict}
                </th>
                <td className="py-2.5">{cell(r.naive)}</td>
                <td className="py-2.5">{cell(r.skeptic)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function BuyerCard({ s }: { s: BuyerSummary }) {
  const about = ABOUT[s.buyer];
  const stats = [
    { label: "Spent", value: `${s.spentUsdc.toFixed(2)} USDC` },
    { label: "Team-hours bought", value: s.paid },
    { label: "Bought calls scored", value: s.calls },
    { label: "Brier of those calls", value: fmtBrier(s.brier) },
    {
      label: "Monkeys beaten",
      value: s.monkeysBeaten === null ? "—" : `${Math.round(s.monkeysBeaten)} / 1,000`,
    },
    { label: "Refused", value: s.refused },
  ];
  return (
    <section className="rounded-md border border-line p-5">
      <p className="eyebrow">Buyer</p>
      <h2 className="mt-1 text-3xl text-ink">{about.title}</h2>
      <p className="mt-2 text-sm text-ink-2">{about.rule}</p>
      <a
        href={explorer("address", about.wallet)}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-2 inline-block font-mono text-xs text-ink-3 hover:text-brand"
      >
        wallet {shortHash(about.wallet)} ↗
      </a>
      <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-line pt-4 sm:grid-cols-3">
        {stats.map((x) => (
          <div key={x.label}>
            <dt className="eyebrow">{x.label}</dt>
            <dd className="mt-1 font-mono text-lg text-ink tabular-nums">{x.value}</dd>
          </div>
        ))}
      </dl>
      {s.failed + s.unverified > 0 ? (
        <p className="mt-4 text-xs text-ink-3">
          {s.failed} failed payment{s.failed === 1 ? "" : "s"}, {s.unverified} purchase
          {s.unverified === 1 ? "" : "s"} that did not match the seal.
        </p>
      ) : null}
    </section>
  );
}

export default async function BuyersPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  const { summary, decisions, error } = await loadBuyers(getRepo());
  const pages = pageCount(decisions.length);
  const page = pageParam((await searchParams).page, pages);
  return (
    <div className="py-12">
      <p className="eyebrow">
        Buyers · x402 on <Sol /> devnet
      </p>
      <h1 className="mt-3 text-5xl text-ink">Two buyers, one rule apart</h1>
      <p className="mt-4 max-w-3xl text-ink-2">
        A minute into each hour, once no more seals can join it, two agents shop for the teams&apos;
        sealed calls at $0.01 devnet USDC each, paid over x402 straight to the team&apos;s wallet.
        Each checks what it bought against the team&apos;s seal on chain, and the program scores
        those calls after the hour. Same teams, same price: the only difference is whether the buyer
        asks the chain for proof of skill first.
      </p>
      {error ? (
        <p className="mt-4 text-sm text-down">
          Solana could not be read just now ({error}); quality numbers are missing.
        </p>
      ) : null}
      <div className="mt-10 grid gap-6 md:grid-cols-2">
        {summary.map((s) => (
          <BuyerCard key={s.buyer} s={s} />
        ))}
      </div>
      <p className="mt-4 max-w-3xl text-xs leading-relaxed text-ink-3">
        For now both sides are Monkeybench&apos;s: the teams being paid are our own analysts and the
        example agent. What this shows is the rule, not revenue. The rules are in the{" "}
        <Link href="/method" className="underline underline-offset-2 hover:text-ink">
          pre-registration
        </Link>
        .
      </p>

      {decisions.length > 0 ? <WhereTheMoneyWent decisions={decisions} /> : null}

      <h2 id="decisions" className="mt-14 scroll-mt-24 text-2xl text-ink">
        Every decision
      </h2>
      {decisions.length > 0 ? (
        <p className="mt-2 text-sm text-ink-2">
          Newest hour first; older hours are on the next pages.
        </p>
      ) : null}
      {decisions.length === 0 ? (
        <p className="mt-4 text-sm text-ink-3">No hour has been shopped yet.</p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[46rem] border-collapse text-sm">
            <thead>
              <tr className="border-b border-line text-left">
                {["Hour (UTC)", "Buyer", "Team", "Decision", "Detail", "Seal check"].map((h) => (
                  <th key={h} scope="col" className="eyebrow py-2.5 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pageSlice(decisions, page).map((d) => (
                <tr key={`${d.t}:${d.buyer}:${d.team}`} className="border-b border-line">
                  <td className="py-2.5 font-mono text-ink-2 tabular-nums">{utcDateHour(d.t)}</td>
                  <td className="py-2.5 text-ink">
                    {ABOUT[d.buyer as BuyerSummary["buyer"]]?.title ?? d.buyer}
                  </td>
                  <td className="py-2.5 font-semibold text-ink">{d.team}</td>
                  <td
                    className={`py-2.5 font-semibold ${
                      d.decision === "paid"
                        ? "text-brand"
                        : d.decision === "failed"
                          ? "text-down"
                          : "text-ink-2"
                    }`}
                  >
                    {d.decision}
                  </td>
                  <td className="py-2.5 text-ink-2">
                    {d.txSig ? (
                      <a
                        href={explorer("tx", d.txSig)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-mono text-xs hover:text-brand"
                      >
                        {d.amountUsdc} USDC · {shortHash(d.txSig)} ↗
                      </a>
                    ) : (
                      <span className="text-xs">{d.reason}</span>
                    )}
                  </td>
                  <td className="py-2.5 font-mono text-xs">
                    {d.verified === null ? (
                      <span className="text-ink-3">—</span>
                    ) : d.verified ? (
                      <span className="text-brand">matches</span>
                    ) : (
                      <span className="text-down">mismatch</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager
        page={page}
        pages={pages}
        total={decisions.length}
        size={PAGE_SIZE}
        href={(p) => `/buyers${p === 1 ? "" : `?page=${p}`}#decisions`}
        label="Decision pages"
        noun="decisions"
      />
    </div>
  );
}
