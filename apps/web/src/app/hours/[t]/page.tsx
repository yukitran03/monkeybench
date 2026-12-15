import {
  IconCheckCircle,
  IconExternal,
  IconLock,
  IconPending,
  IconShieldCheck,
} from "@/components/icons";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Attribution } from "@/components/attribution";
import { CallsTable } from "@/components/calls-table";
import { Receipt } from "@/components/receipt";
import { Countdown } from "@/components/countdown";
import { Empty } from "@/components/empty";
import { StatusChip } from "@/components/status-chip";
import { TokensTable } from "@/components/tokens-table";
import { loadHour, type HourView } from "@/lib/data";
import { cached, getRepo } from "@/lib/db";
import { explorerTx, utcDateHour, utcHour } from "@/lib/format";

export const dynamic = "force-dynamic";

const STEPS = [
  { key: "picked", label: "Tokens picked", done: (s: string) => s !== "pending" },
  {
    key: "sealed",
    label: "Sealed on Solana",
    done: (s: string) => ["committed", "settled", "lessoned"].includes(s),
  },
  {
    key: "settled",
    label: "Settled from candles",
    done: (s: string) => ["settled", "lessoned"].includes(s),
  },
  { key: "lessons", label: "Lessons written", done: (s: string) => s === "lessoned" },
];

function Field({ label, value, href }: { label: string; value: string | null; href?: string }) {
  return (
    <div className="min-w-0">
      <div className="text-xs text-ink-3">{label}</div>
      {value && href ? (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex max-w-full items-center gap-1 truncate font-mono text-xs hover:text-brand"
        >
          <span className="truncate">{value}</span>{" "}
          <IconExternal className="size-3 shrink-0" aria-hidden />
        </a>
      ) : (
        <div className="truncate font-mono text-xs">{value ?? "—"}</div>
      )}
    </div>
  );
}

export default async function HourPage({ params }: { params: Promise<{ t: string }> }) {
  const t = Number((await params).t);
  if (!Number.isInteger(t)) notFound();
  const repo = getRepo();
  const view: HourView | null = repo
    ? await cached(`hour:${t}`, 15_000, () => loadHour(repo, t), { staleMs: 0 })
    : null;
  if (view === null) notFound();
  const { batch } = view;

  return (
    <section className="py-8">
      <div className="text-xs text-ink-3">
        <Link href="/hours" className="hover:text-brand">
          Hours
        </Link>{" "}
        / {utcDateHour(t)}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-bold tracking-tight">Hour {utcDateHour(t)}</h1>
        <StatusChip status={batch.status} />
      </div>
      {batch.error ? <p className="mt-2 text-sm text-ink-2">{batch.error}</p> : null}

      <ol className="mt-6 grid gap-3 sm:grid-cols-4">
        {STEPS.map((step) => {
          const done = step.done(batch.status);
          return (
            <li
              key={step.key}
              className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-sm ${done ? "border-brand-line bg-brand-soft font-semibold text-brand-dark" : "border-line text-ink-3"}`}
            >
              {done ? (
                <IconCheckCircle className="size-4" aria-hidden />
              ) : (
                <IconPending className="size-4" aria-hidden />
              )}
              {step.label}
            </li>
          );
        })}
      </ol>

      <div className="mt-6">
        <Receipt
          eyebrow={<>The hour&apos;s record · {utcDateHour(t)} UTC</>}
          code={batch.batchHash ?? batch.callsRoot ?? `hour ${t}`}
          stub={
            batch.memoSig ? (
              <>
                <p>Sealed on Solana before the hour. Anyone can hash the record again.</p>
                <Link
                  href={`/verify?t=${t}`}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-brand px-3 py-2 text-xs font-semibold text-accent-foreground hover:bg-brand-dark"
                >
                  <IconShieldCheck className="size-4" aria-hidden /> Verify this hour
                </Link>
              </>
            ) : (
              <p>Not sealed on Solana yet.</p>
            )
          }
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Batch hash (sha256 of the record)" value={batch.batchHash} />
            <Field label="Calls Merkle root" value={batch.callsRoot} />
            <Field label="CoinGecko inputs Merkle root" value={batch.snapshotRoot} />
            <Field
              label="Batch memo on Solana"
              value={batch.memoSig}
              href={batch.memoSig ? explorerTx(batch.memoSig) : undefined}
            />
            <Field
              label="Settle memo on Solana"
              value={batch.settleSig}
              href={batch.settleSig ? explorerTx(batch.settleSig) : undefined}
            />
          </div>
        </Receipt>
      </div>

      <h2 className="mt-10 mb-3 text-xl font-bold tracking-tight">Tokens</h2>
      {view.tokens.length > 0 ? (
        <TokensTable tokens={view.tokens} />
      ) : (
        <Empty title="No tokens were picked this hour" />
      )}
      <Attribution className="mt-3" />

      <h2 className="mt-10 mb-3 text-xl font-bold tracking-tight">Calls</h2>
      {view.revealed ? (
        <CallsTable calls={view.calls} tokens={view.tokens} />
      ) : batch.status === "committed" ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line bg-wash px-6 py-10 text-center">
          <IconLock className="size-6 text-brand" aria-hidden />
          <p className="font-semibold">{batch.callCount} calls are sealed</p>
          <p className="max-w-md text-sm text-ink-2">
            Only their hash is public until the hour settles at {utcHour(t + 3900)}. Then the calls
            are revealed and anyone can check they hash to the root above.
          </p>
          <Countdown targetSec={t + 3900} className="font-mono text-2xl font-semibold" />
        </div>
      ) : (
        <Empty title="No calls to show for this hour" />
      )}
    </section>
  );
}
