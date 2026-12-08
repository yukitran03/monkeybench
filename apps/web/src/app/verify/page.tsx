import { Empty } from "@/components/empty";
import { VerifyPanel, type VerifiableHour } from "@/components/verify-panel";
import { loadHours } from "@/lib/data";
import { cached, getRepo } from "@/lib/db";
import { utcDateHour } from "@/lib/format";
import { initialHour } from "@/lib/verify";
import { CG, Sol } from "@/components/brand-marks";

export const dynamic = "force-dynamic";

const SEALED = new Set(["committed", "settled", "lessoned"]);

export default async function VerifyPage({
  searchParams,
}: {
  searchParams: Promise<{ t?: string }>;
}) {
  const repo = getRepo();
  const hours = repo ? await cached("hours", 30_000, () => loadHours(repo, 168)) : [];
  const verifiable: VerifiableHour[] = hours
    .filter((h) => SEALED.has(h.status))
    .map((h) => ({
      t: h.t,
      label: utcDateHour(h.t),
      status: h.status === "committed" ? "sealed" : "settled",
    }));
  const { t: initialT, notice } = initialHour((await searchParams).t, verifiable);
  const rpcUrl = process.env.NEXT_PUBLIC_SOLANA_RPC_URL ?? "https://api.devnet.solana.com";

  return (
    <section className="py-8">
      <h1 className="text-3xl font-bold tracking-tight">Verify an hour</h1>
      <p className="mt-2 max-w-3xl text-ink-2">
        You don&apos;t have to trust this site. Your browser downloads the hour&apos;s sealed record
        from here, reads the memo straight from <Sol />, and recomputes every hash itself. Then
        press &quot;Tamper&quot; to see a single changed number get caught.
      </p>
      <div className="mt-6">
        {verifiable.length > 0 ? (
          <>
            {notice ? <p className="mb-3 text-sm text-ink-2">{notice}</p> : null}
            <VerifyPanel hours={verifiable} initialT={initialT} rpcUrl={rpcUrl} />
          </>
        ) : (
          <Empty title="No sealed hours yet">
            The first hour can be verified as soon as its memo lands on Solana.
          </Empty>
        )}
      </div>
      <div className="mt-8 grid gap-4 text-sm text-ink-2 md:grid-cols-3">
        <div className="rounded-2xl border border-line p-4">
          <b className="text-ink">The seal.</b> Before each hour, the record of every call (as a
          Merkle root) and every <CG /> response the analysts read is hashed, and the hash is sealed
          in the Monkeybench program on <Sol />: one seal per hour, never changed.
        </div>
        <div className="rounded-2xl border border-line p-4">
          <b className="text-ink">The time.</b> The program refuses any seal once the hour has
          started, by <Sol>Solana&apos;s</Sol> own clock.
        </div>
        <div className="rounded-2xl border border-line p-4">
          <b className="text-ink">The reveal.</b> After settlement the calls are published. Hashing
          them must give the sealed root; change one digit and it doesn&apos;t.
        </div>
      </div>
    </section>
  );
}
