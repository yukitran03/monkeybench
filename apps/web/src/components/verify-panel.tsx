"use client";

import { Button } from "@heroui/react";
import {
  IconCheckCircle,
  IconNotFound,
  IconOffline,
  IconShieldCheck,
  IconTamper,
  IconXCircle,
} from "@/components/icons";
// The ids entry point only: the package index pulls in node:crypto, which has no browser build.
import { PROGRAM_ID } from "@monkeybench/chain/ids";
import { useState } from "react";
import {
  defaultHour,
  chainReader,
  verifyHour,
  type HourJson,
  type VerifyOutcome,
} from "@/lib/verify";

export interface VerifiableHour {
  t: number;
  label: string;
  status: string;
}

type Outcome =
  { state: "idle" } | { state: "running" } | VerifyOutcome | { state: "error"; message: string };

const TAMPER_NOTE = {
  calls: "One revealed probability was raised by 0.01 before checking, as a forger would.",
  record:
    "This hour's calls are still sealed, so the sealed record itself was changed (its call count) before checking.",
};

/**
 * Runs every check in this browser: the record comes from this site, the memo comes straight from
 * Solana, and the hashes are recomputed here. "Tamper" changes one thing before checking.
 */
export function VerifyPanel({
  hours,
  initialT,
  rpcUrl,
}: {
  hours: VerifiableHour[];
  initialT: number | null;
  rpcUrl: string;
}) {
  const [t, setT] = useState<number | null>(initialT ?? defaultHour(hours));
  const [outcome, setOutcome] = useState<Outcome>({ state: "idle" });

  async function run(withTamper: boolean) {
    if (t === null) return;
    setOutcome({ state: "running" });
    try {
      const res = await fetch(`/api/hours/${t}`);
      if (!res.ok) throw new Error(`this site answered ${res.status}`);
      const hour = (await res.json()) as HourJson;
      setOutcome(await verifyHour(t, hour, chainReader(rpcUrl), withTamper));
    } catch (error) {
      setOutcome({
        state: "error",
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return (
    <div className="rounded-2xl border border-line p-5">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-xs font-semibold text-ink-2">
          Hour
          <select
            className="rounded-xl border border-line bg-wash px-3 py-2 text-sm font-semibold text-ink"
            value={t ?? ""}
            onChange={(e) => {
              setT(Number(e.target.value));
              setOutcome({ state: "idle" });
            }}
          >
            {hours.map((h) => (
              <option key={h.t} value={h.t}>
                {h.label} · {h.status}
              </option>
            ))}
          </select>
        </label>
        <Button
          variant="primary"
          onPress={() => run(false)}
          isDisabled={t === null || outcome.state === "running"}
        >
          <IconShieldCheck className="size-4" aria-hidden /> Run checks
        </Button>
        <Button
          variant="outline"
          onPress={() => run(true)}
          isDisabled={t === null || outcome.state === "running"}
        >
          <IconTamper className="size-4" aria-hidden /> Tamper with it, then check
        </Button>
      </div>

      <div className="mt-5" aria-live="polite">
        {outcome.state === "idle" ? (
          <p className="text-sm text-ink-3">Pick an hour and run the checks.</p>
        ) : null}
        {outcome.state === "running" ? (
          <p className="text-sm text-ink-2">Reading the memo from Solana and hashing…</p>
        ) : null}
        {outcome.state === "unreachable" ? (
          <p className="flex items-center gap-2 text-sm text-ink-2">
            <IconOffline className="size-4 shrink-0 text-warning" aria-hidden /> Could not reach
            Solana ({outcome.message}). Nothing was checked; try again.
          </p>
        ) : null}
        {outcome.state === "memo-missing" ? (
          <p className="flex items-start gap-2 text-sm text-ink-2">
            <IconNotFound className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
            <span>
              Solana did not return the memo transaction{" "}
              <span className="font-mono text-xs">{outcome.memoSig}</span>. The RPC may be behind,
              or set to another cluster. Nothing was compared, so nothing failed; try again later.
            </span>
          </p>
        ) : null}
        {outcome.state === "error" ? (
          <p className="text-sm text-down">Could not check this hour: {outcome.message}</p>
        ) : null}
        {outcome.state === "done" ? (
          <>
            {outcome.tampered ? (
              <p className="mb-3 rounded-xl bg-warning/15 px-3 py-2 text-sm text-warn-ink">
                {TAMPER_NOTE[outcome.tampered]}
              </p>
            ) : null}
            <p className="mb-3 text-xs text-ink-3">
              {outcome.mode === "program" ? (
                <>
                  Read from the{" "}
                  <a
                    href={`https://explorer.solana.com/address/${PROGRAM_ID}?cluster=devnet`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-brand hover:underline"
                  >
                    Monkeybench Seal program
                  </a>
                  , which accepts one seal per team per hour, only before the hour, only from the
                  team&apos;s wallet.
                </>
              ) : (
                "This hour's period has no first hour on chain: it was sealed with a memo only, so the memo checks apply."
              )}
            </p>
            <ul className="space-y-2">
              {outcome.checks.map((c) => (
                <li key={c.id} className="flex items-start gap-2">
                  {c.ok ? (
                    <IconCheckCircle
                      className="mt-0.5 size-5 shrink-0 text-up"
                      aria-label="passed"
                    />
                  ) : (
                    <IconXCircle className="mt-0.5 size-5 shrink-0 text-down" aria-label="failed" />
                  )}
                  <div className="min-w-0">
                    <div className="text-sm font-semibold">{c.label}</div>
                    <div className="truncate font-mono text-xs text-ink-3">{c.detail}</div>
                  </div>
                </li>
              ))}
            </ul>
            {!outcome.revealed ? (
              <p className="mt-3 text-xs text-ink-3">
                The calls of this hour are still sealed, so only the seal itself can be checked now.
              </p>
            ) : null}
          </>
        ) : null}
      </div>
    </div>
  );
}
