/**
 * Verification that runs in the browser with WebCrypto. It mirrors @monkeybench/core byte for byte
 * (canonical JSON, sha256, Merkle with 0x00 leaf and 0x01 node prefixes), which the tests check.
 */

/** Deterministic JSON: sorted keys at every depth, no whitespace. */
export function canonicalJson(value: unknown): string {
  if (value === null) return "null";
  switch (typeof value) {
    case "string":
    case "boolean":
      return JSON.stringify(value);
    case "number":
      if (!Number.isFinite(value)) throw new Error("non-finite number");
      return JSON.stringify(value);
    case "object": {
      if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
      const o = value as Record<string, unknown>;
      return `{${Object.keys(o)
        .sort()
        .map((k) => `${JSON.stringify(k)}:${canonicalJson(o[k])}`)
        .join(",")}}`;
    }
    default:
      throw new Error(`unsupported value of type ${typeof value}`);
  }
}

const hex = (bytes: ArrayBuffer) =>
  [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
const fromHex = (h: string) => new Uint8Array(h.match(/../g)!.map((x) => parseInt(x, 16)));

async function digest(bytes: Uint8Array): Promise<string> {
  return hex(await crypto.subtle.digest("SHA-256", bytes as BufferSource));
}

export async function sha256Hex(text: string): Promise<string> {
  return digest(new TextEncoder().encode(text));
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** Merkle root over ordered hex leaves; an odd node is promoted unchanged. */
export async function merkleRoot(leavesHex: string[]): Promise<string> {
  if (leavesHex.length === 0) throw new Error("no leaves");
  let level = await Promise.all(
    leavesHex.map((l) => digest(concat(new Uint8Array([0]), fromHex(l)))),
  );
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const right = level[i + 1];
      next.push(
        right === undefined
          ? level[i]!
          : await digest(concat(new Uint8Array([1]), fromHex(level[i]!), fromHex(right))),
      );
    }
    level = next;
  }
  return level[0]!;
}

export interface PlainCall {
  variant: string;
  token: string;
  p: number;
  reason: string;
}

export function leafOfCall(c: PlainCall): Promise<string> {
  return sha256Hex(canonicalJson({ variant: c.variant, token: c.token, p: c.p, reason: c.reason }));
}

export interface Check {
  id: "memo" | "record" | "time" | "count" | "calls";
  label: string;
  ok: boolean;
  detail: string;
}

/**
 * The checks anyone can run on an hour: the memo exists, the record hashes to the memo's hash, it
 * was sealed before the hour began, and (once revealed) the calls match the sealed count and root.
 */
export async function checkBatch(input: {
  t: number;
  batchJson: string;
  memoText: string | null;
  sealedAt: number | null;
  calls: PlainCall[] | null;
}): Promise<Check[]> {
  const checks: Check[] = [];
  const memoMatch = input.memoText?.match(/^mb1:batch:(\d+):([0-9a-f]{64})$/) ?? null;
  checks.push({
    id: "memo",
    label: "The memo on Solana names this hour",
    ok: memoMatch !== null && Number(memoMatch[1]) === input.t,
    detail: input.memoText ?? "no memo found",
  });

  const recordHash = await sha256Hex(input.batchJson);
  checks.push({
    id: "record",
    label: "The published record hashes to the memo's hash",
    ok: memoMatch !== null && memoMatch[2] === recordHash,
    detail: `sha256(record) = ${recordHash}`,
  });

  checks.push({
    id: "time",
    label: "It was sealed before the hour started",
    ok: input.sealedAt !== null && input.sealedAt < input.t,
    detail:
      input.sealedAt === null
        ? "block time unknown"
        : `sealed ${input.t - input.sealedAt} s before the hour`,
  });

  if (input.calls === null) return checks;
  const record = JSON.parse(input.batchJson) as { callCount?: number; callsRoot?: string };
  checks.push({
    id: "count",
    label: "The revealed calls are exactly the sealed number",
    ok: input.calls.length === record.callCount,
    detail: `${input.calls.length} revealed, ${record.callCount ?? "?"} sealed`,
  });

  const sorted = [...input.calls].sort((a, b) =>
    a.variant === b.variant ? (a.token < b.token ? -1 : 1) : a.variant < b.variant ? -1 : 1,
  );
  const root = sorted.length > 0 ? await merkleRoot(await Promise.all(sorted.map(leafOfCall))) : "";
  checks.push({
    id: "calls",
    label: "The revealed calls hash to the sealed calls root",
    ok: root === record.callsRoot,
    detail: `recomputed root ${root || "—"}`,
  });
  return checks;
}

/** Memo text and block time from a `getTransaction` (jsonParsed) response, or null. */
export function memoFromTransaction(
  response: unknown,
): { memo: string; blockTime: number | null } | null {
  const result = (
    response as {
      result?: {
        blockTime?: number | null;
        transaction?: { message?: { instructions?: unknown[] } };
      } | null;
    }
  )?.result;
  const instructions = result?.transaction?.message?.instructions ?? [];
  for (const ix of instructions) {
    const i = ix as { program?: string; parsed?: unknown };
    if (i.program === "spl-memo" && typeof i.parsed === "string")
      return { memo: i.parsed, blockTime: result?.blockTime ?? null };
  }
  return null;
}

/** Reads a memo transaction from Solana. Throws on network or RPC errors ("unreachable"). */
export async function fetchMemo(
  rpcUrl: string,
  signature: string,
): Promise<{ memo: string; blockTime: number | null } | null> {
  const res = await fetch(rpcUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "getTransaction",
      params: [
        signature,
        { encoding: "jsonParsed", maxSupportedTransactionVersion: 0, commitment: "confirmed" },
      ],
    }),
  });
  if (!res.ok) throw new Error(`Solana RPC answered ${res.status}`);
  const body = (await res.json()) as { error?: { message?: string } };
  if (body.error) {
    if (/invalid|not found|WrongSize/i.test(body.error.message ?? "")) return null;
    throw new Error(body.error.message ?? "Solana RPC error");
  }
  return memoFromTransaction(body);
}

/** An hour as /api/hours/[t] returns it, the part verification needs. */
export interface HourJson {
  batchJson: string | null;
  memoSig: string | null;
  revealed: boolean;
  calls: PlainCall[];
}

export type VerifyOutcome =
  | { state: "done"; checks: Check[]; revealed: boolean; tampered: "calls" | "record" | null }
  | { state: "memo-missing"; memoSig: string }
  | { state: "unreachable"; message: string };

/**
 * Changes what a forger would change: one revealed probability, or, while the calls are still
 * sealed, the sealed record itself (its call count).
 */
function tamper(hour: HourJson): { hour: HourJson; what: "calls" | "record" } {
  if (hour.revealed && hour.calls.length > 0)
    return {
      hour: {
        ...hour,
        calls: hour.calls.map((c, i) =>
          i === 0 ? { ...c, p: Number((c.p + 0.01).toFixed(4)) } : c,
        ),
      },
      what: "calls",
    };
  const batchJson = (hour.batchJson ?? "").replace(
    /"callCount":(\d+)/,
    (_, n: string) => `"callCount":${Number(n) + 1}`,
  );
  return { hour: { ...hour, batchJson }, what: "record" };
}

/**
 * Checks one sealed hour against its memo. A memo that cannot be read, or is not found, is its own
 * outcome: nothing was compared, so nothing is reported as failed.
 */
export async function verifyHour(
  t: number,
  hour: HourJson,
  readMemo: (signature: string) => Promise<{ memo: string; blockTime: number | null } | null>,
  withTamper: boolean,
): Promise<VerifyOutcome> {
  if (!hour.batchJson || !hour.memoSig) throw new Error("this hour was never sealed");
  let memo: Awaited<ReturnType<typeof readMemo>>;
  try {
    memo = await readMemo(hour.memoSig);
  } catch (error) {
    return {
      state: "unreachable",
      message: error instanceof Error ? error.message : String(error),
    };
  }
  if (memo === null) return { state: "memo-missing", memoSig: hour.memoSig };
  const changed = withTamper ? tamper(hour) : null;
  const h = changed?.hour ?? hour;
  const checks = await checkBatch({
    t,
    batchJson: h.batchJson!,
    memoText: memo.memo,
    sealedAt: memo.blockTime,
    calls: h.revealed ? h.calls : null,
  });
  return { state: "done", checks, revealed: h.revealed, tampered: changed?.what ?? null };
}

/** The hour /verify opens on: the newest settled one, where every check can run. */
export function defaultHour(hours: readonly { t: number; status: string }[]): number | null {
  return (hours.find((h) => h.status === "settled") ?? hours[0])?.t ?? null;
}

/**
 * The hour /verify opens on. An asked hour that can't be verified gets a notice instead of a
 * silent switch to another hour.
 */
export function initialHour(
  asked: string | undefined,
  hours: readonly { t: number; status: string }[],
): { t: number | null; notice: string | null } {
  const t = Number(asked);
  if (asked !== undefined && hours.some((h) => h.t === t)) return { t, notice: null };
  return {
    t: defaultHour(hours),
    notice:
      asked === undefined
        ? null
        : "That hour has no seal among the last 168 hours, so the newest settled hour is shown.",
  };
}
