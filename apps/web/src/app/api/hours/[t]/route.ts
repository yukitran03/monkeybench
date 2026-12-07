import { NextResponse } from "next/server";
import { loadHour } from "@/lib/data";
import { getRepo } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * One hour as JSON for verifiers: the exact committed record, the memo signatures and, once the
 * hour has settled, the calls and outcomes. Before settlement no call leaves the server.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ t: string }> }) {
  const t = Number((await params).t);
  const repo = getRepo();
  if (!Number.isInteger(t) || repo === null)
    return NextResponse.json({ error: "not found" }, { status: 404 });
  const view = await loadHour(repo, t);
  if (view === null) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json({
    t,
    status: view.batch.status,
    batchJson: view.batchJson,
    batchHash: view.batch.batchHash,
    memoSig: view.batch.memoSig,
    settleSig: view.batch.settleSig,
    revealed: view.revealed,
    period: view.period,
    calls: view.calls.map((c) => ({
      variant: c.variant,
      token: c.token,
      p: c.p,
      reason: c.reason,
    })),
    outcomes:
      view.calls.length > 0
        ? [
            ...new Map(
              view.calls.map((c) => [c.token, { token: c.token, y: c.y, void: c.void }]),
            ).values(),
          ]
        : [],
  });
}
