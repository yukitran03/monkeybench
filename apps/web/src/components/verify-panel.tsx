"use client";

import { Button } from "@heroui/react";
import { CheckCircle2, CloudOff, ShieldCheck, Swords, XCircle } from "lucide-react";
import { useState } from "react";
import { checkBatch, fetchMemo, type Check, type PlainCall } from "@/lib/verify";

export interface VerifiableHour {
  t: number;
  label: string;
  status: string;
}

type Outcome =
  | { state: "idle" }
  | { state: "running" }
  | { state: "done"; checks: Check[]; revealed: boolean; tampered: boolean }
  | { state: "unreachable"; message: string }
  | { state: "error"; message: string };

interface HourJson {
  batchJson: string | null;
  memoSig: string | null;
  revealed: boolean;
  calls: PlainCall[];
}

/**
 * Runs every check in this browser: the record comes from this site, the memo comes straight from
 * Solana, and the hashes are recomputed here. "Tamper" changes one probability before checking.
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
  const [t, setT] = useState<number | null>(initialT ?? hours[0]?.t ?? null);
  const [outcome, setOutcome] = useState<Outcome>({ state: "idle" });

  async function run(tamper: boolean) {
    if (t === null) return;
    setOutcome({ state: "running" });
    try {
      const res = await fetch(`/api/hours/${t}`);
      if (!res.ok) throw new Error(`this site answered ${res.status}`);
      const hour = (await res.json()) as HourJson;
      if (!hour.batchJson || !hour.memoSig) throw new Error("this hour was never sealed");
      let memo: Awaited<ReturnType<typeof fetchMemo>>;
      try {
        memo = await fetchMemo(rpcUrl, hour.memoSig);
      } catch (error) {
        setOutcome({
          state: "unreachable",
          message: error instanceof Error ? error.message : String(error),
        });
        return;
      }
      const calls = hour.revealed
        ? hour.calls.map((c, i) =>
            tamper && i === 0 ? { ...c, p: Number((c.p + 0.01).toFixed(4)) } : c,
          )
        : null;
      const checks = await checkBatch({
        t,
        batchJson: hour.batchJson,
        memoText: memo?.memo ?? null,
        sealedAt: memo?.blockTime ?? null,
        calls,
      });
      setOutcome({
        state: "done",
        checks,
        revealed: hour.revealed,
        tampered: tamper && hour.revealed,
      });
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
          <ShieldCheck className="size-4" aria-hidden /> Run checks
        </Button>
        <Button
          variant="outline"
          onPress={() => run(true)}
          isDisabled={t === null || outcome.state === "running"}
        >
          <Swords className="size-4" aria-hidden /> Tamper with one call, then check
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
            <CloudOff className="size-4 text-warning" aria-hidden /> Could not reach Solana (
            {outcome.message}). Nothing was checked; try again.
          </p>
        ) : null}
        {outcome.state === "error" ? (
          <p className="text-sm text-down">Could not check this hour: {outcome.message}</p>
        ) : null}
        {outcome.state === "done" ? (
          <>
            {outcome.tampered ? (
              <p className="mb-3 rounded-xl bg-warning/15 px-3 py-2 text-sm text-[#8a6400]">
                One probability was raised by 0.01 before checking, as a forger would.
              </p>
            ) : null}
            <ul className="space-y-2">
              {outcome.checks.map((c) => (
                <li key={c.id} className="flex items-start gap-2">
                  {c.ok ? (
                    <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-up" aria-label="passed" />
                  ) : (
                    <XCircle className="mt-0.5 size-5 shrink-0 text-down" aria-label="failed" />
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
