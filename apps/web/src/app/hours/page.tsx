import { IconExternal } from "@/components/icons";
import Link from "next/link";
import { Empty } from "@/components/empty";
import { StatusChip } from "@/components/status-chip";
import { Pager } from "@/components/pager";
import { loadHourPage } from "@/lib/data";
import { cached, getRepo } from "@/lib/db";
import { PAGE_SIZE, askedPage } from "@/lib/pages";
import { explorerTx, shortHash, utcDateHour } from "@/lib/format";
import { Sol } from "@/components/brand-marks";

export const dynamic = "force-dynamic";

export default async function HoursPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  const asked = askedPage((await searchParams).page);
  const repo = getRepo();
  const { hours, page, pages, total } = repo
    ? await cached(`hours:${asked}`, 30_000, () => loadHourPage(repo, String(asked)))
    : { hours: [], page: 1, pages: 1, total: 0 };

  return (
    <section className="py-8">
      <h1 className="text-3xl font-bold tracking-tight">Hours</h1>
      <p className="mt-2 max-w-3xl text-ink-2">
        Every hour is sealed on <Sol /> before it starts and settled 65 minutes later. Missed and
        skipped hours stay on the list with the reason. The newest hours come first; older ones are
        on the next pages.
      </p>
      <div className="mt-6 overflow-x-auto rounded-2xl border border-line">
        {hours.length === 0 ? (
          <Empty title="No hours yet" />
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs text-ink-2">
                <th className="px-4 py-3 font-semibold">Hour</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 text-right font-semibold">Tokens</th>
                <th className="px-4 py-3 text-right font-semibold">Calls</th>
                <th className="px-4 py-3 font-semibold">Memo on Solana</th>
                <th className="px-4 py-3 font-semibold">Note</th>
              </tr>
            </thead>
            <tbody>
              {hours.map((h) => (
                <tr key={h.t} className="border-b border-line last:border-0 hover:bg-wash">
                  <td className="px-4 py-3 font-semibold">
                    <Link href={`/hours/${h.t}`} className="hover:text-brand">
                      {utcDateHour(h.t)}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    <StatusChip status={h.status} />
                  </td>
                  <td className="px-4 py-3 text-right">{h.tokenCount || "—"}</td>
                  <td className="px-4 py-3 text-right">{h.callCount || "—"}</td>
                  <td className="px-4 py-3 font-mono text-xs">
                    {h.memoSig ? (
                      <a
                        href={explorerTx(h.memoSig)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 hover:text-brand"
                      >
                        {shortHash(h.memoSig)} <IconExternal className="size-3" aria-hidden />
                      </a>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="max-w-72 truncate px-4 py-3 text-xs text-ink-3">
                    {h.reason ?? ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <Pager
        page={page}
        pages={pages}
        total={total}
        size={PAGE_SIZE}
        href={(p) => (p === 1 ? "/hours" : `/hours?page=${p}`)}
        label="Hours pages"
        noun="hours"
      />
    </section>
  );
}
