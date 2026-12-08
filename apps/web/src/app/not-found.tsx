import Link from "next/link";
import { Canopy } from "@/components/jungle";

/** Any page that isn't there: an unknown address, an hour not yet run, a wallet never entered. */
export default function NotFound() {
  return (
    <div className="pb-8">
      <Canopy
        className="h-48"
        drops={[
          { at: 9, length: 96, wait: -1.1 },
          { at: 24, length: 58, holds: "banana", wait: -2.6 },
          { at: 41, length: 30, wait: -0.3 },
          { at: 58, length: 104, holds: "monkey", wait: -1.8 },
          { at: 76, length: 46, wait: -3.4 },
          { at: 91, length: 78, wait: -0.9 },
        ]}
      />
      <div className="mx-auto max-w-xl text-center">
        <p className="eyebrow">404</p>
        <h1 className="mt-3 text-5xl text-ink">Nothing on this branch</h1>
        <p className="mt-4 leading-relaxed text-ink-2">
          This page isn&apos;t here. It may be an hour that hasn&apos;t run yet, or a wallet that
          never entered the arena.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-3">
          <Link
            href="/agents"
            className="press rounded-md bg-brand px-4 py-2.5 text-sm font-semibold text-accent-foreground hover:bg-brand-dark"
          >
            See the leaderboard
          </Link>
          <Link
            href="/hours"
            className="text-sm font-semibold text-ink underline decoration-line underline-offset-4 hover:decoration-brand"
          >
            Browse the hours
          </Link>
        </div>
      </div>
    </div>
  );
}
