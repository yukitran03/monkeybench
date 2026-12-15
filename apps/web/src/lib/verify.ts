import {
  ADMIN,
  PROGRAM_ID,
  decodePeriod,
  decodeProgramData,
  decodeSeal,
  entrantPda,
  periodPda,
  sealPda,
  type PeriodAccount,
  type SealAccount,
} from "@monkeybench/chain";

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
  id: "seal" | "memo" | "record" | "time" | "period" | "rules" | "count" | "calls";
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

  if (input.calls !== null) checks.push(...(await revealedChecks(input.batchJson, input.calls)));
  return checks;
}

/** Once an hour is revealed: the calls are exactly the sealed number and hash to the sealed root. */
async function revealedChecks(batchJson: string, calls: PlainCall[]): Promise<Check[]> {
  const checks: Check[] = [];
  const record = JSON.parse(batchJson) as { callCount?: number; callsRoot?: string };
  checks.push({
    id: "count",
    label: "The revealed calls are exactly the sealed number",
    ok: calls.length === record.callCount,
    detail: `${calls.length} revealed, ${record.callCount ?? "?"} sealed`,
  });

  const sorted = [...calls].sort((a, b) =>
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
  /** The period the site says the hour belongs to. */
  period?: { configHash: string; startT: number | null } | null;
}

/** What /verify reads from Solana. A read that throws means "unreachable", never a failed check. */
export interface ChainReader {
  /** The house seal for hour `t`, or null if there is none. */
  readSeal(t: number): Promise<SealAccount | null>;
  readPeriod(configHash: string, startT: number): Promise<PeriodAccount | null>;
  readProgramData(): Promise<{ slot: bigint; authority: string | null } | null>;
  readMemo(signature: string): Promise<{ memo: string; blockTime: number | null } | null>;
}

export type VerifyOutcome =
  | {
      state: "done";
      /** "program": sealed in the Monkeybench program; "memo": an older hour sealed by memo only. */
      mode: "program" | "memo";
      checks: Check[];
      revealed: boolean;
      tampered: "calls" | "record" | null;
    }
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

async function expectedPeriod(period: HourJson["period"]): Promise<string | null> {
  if (period?.startT == null) return null;
  try {
    return await periodPda(period.configHash, period.startT);
  } catch {
    return null;
  }
}

/** The checks for an hour sealed in the program: the seal itself, its period, and the rules. */
async function programChecks(input: {
  t: number;
  batchJson: string;
  calls: PlainCall[] | null;
  seal: SealAccount;
  expectedPeriod: string | null;
  period: PeriodAccount | null;
  programData: { slot: bigint; authority: string | null } | null;
}): Promise<Check[]> {
  const { t, seal, period, programData } = input;
  const recordHash = await sha256Hex(input.batchJson);
  const checks: Check[] = [
    {
      id: "seal",
      label: "The house sealed this hour in the Monkeybench program",
      ok: seal.t === t,
      detail: "the program keeps one seal per team per hour and never changes it",
    },
    {
      id: "record",
      label: "The published record hashes to the sealed commitment",
      ok: seal.commitment === recordHash,
      detail: `sha256(record) = ${recordHash}`,
    },
    {
      id: "time",
      label: "It was sealed before the hour started",
      ok: seal.sealedAt < t,
      detail: `sealed ${t - seal.sealedAt} s before the hour, by Solana's clock`,
    },
    {
      id: "period",
      label: "It was sealed under the period this site shows",
      ok: input.expectedPeriod !== null && seal.period === input.expectedPeriod,
      detail:
        input.expectedPeriod === null
          ? "this site names no period for the hour"
          : `period ${seal.period}`,
    },
  ];
  if (programData !== null && period !== null) {
    const unchanged = programData.slot < period.openedSlot;
    const frozen = programData.authority === null ? " It is now frozen: no one can change it." : "";
    checks.push({
      id: "rules",
      label: "Nobody changed the rules",
      ok: unchanged,
      detail:
        (unchanged
          ? `The program was last deployed at slot ${programData.slot}, before the period opened at slot ${period.openedSlot}.`
          : `The program was redeployed at slot ${programData.slot}, after the period opened at slot ${period.openedSlot}.`) +
        frozen,
    });
  } else
    checks.push({
      id: "rules",
      label: "Nobody changed the rules",
      ok: false,
      detail: programData === null ? "program data not found" : "the period is not on chain",
    });
  if (input.calls !== null) checks.push(...(await revealedChecks(input.batchJson, input.calls)));
  return checks;
}

/**
 * Checks one sealed hour. An hour sealed in the program gets the program checks. Only an hour whose
 * period has no first hour on chain (sealed by memo before the program) gets the memo checks; for
 * any other hour a missing seal is a failed check, never a memo fallback. A read that fails, or a memo that is not found, is its
 * own outcome: nothing was compared, so nothing is reported as failed.
 */
export async function verifyHour(
  t: number,
  hour: HourJson,
  chain: ChainReader,
  withTamper: boolean,
): Promise<VerifyOutcome> {
  if (!hour.batchJson || !hour.memoSig) throw new Error("this hour was never sealed");
  const changed = withTamper ? tamper(hour) : null;
  const h = changed?.hour ?? hour;
  const calls = h.revealed ? h.calls : null;
  const done = (mode: "program" | "memo", checks: Check[]): VerifyOutcome => ({
    state: "done",
    mode,
    checks,
    revealed: h.revealed,
    tampered: changed?.what ?? null,
  });

  let seal: SealAccount | null;
  let memo: { memo: string; blockTime: number | null } | null = null;
  let period: PeriodAccount | null = null;
  let programData: { slot: bigint; authority: string | null } | null = null;
  try {
    seal = await chain.readSeal(t);
    if (seal !== null) {
      const p = hour.period?.startT != null ? hour.period : null;
      [period, programData] = await Promise.all([
        p ? chain.readPeriod(p.configHash, p.startT!) : Promise.resolve(null),
        chain.readProgramData(),
      ]);
    } else if (hour.period?.startT == null) memo = await chain.readMemo(hour.memoSig);
  } catch (error) {
    return {
      state: "unreachable",
      message: error instanceof Error ? error.message : String(error),
    };
  }

  if (seal === null && hour.period?.startT != null)
    return done("program", [
      {
        id: "seal",
        label: "The house sealed this hour in the Monkeybench program",
        ok: false,
        detail: "the hour's period is on chain, but the program holds no house seal for this hour",
      },
    ]);
  if (seal !== null)
    return done(
      "program",
      await programChecks({
        t,
        batchJson: h.batchJson!,
        calls,
        seal,
        expectedPeriod: await expectedPeriod(hour.period),
        period,
        programData,
      }),
    );
  if (memo === null) return { state: "memo-missing", memoSig: hour.memoSig };
  return done(
    "memo",
    await checkBatch({
      t,
      batchJson: h.batchJson!,
      memoText: memo.memo,
      sealedAt: memo.blockTime,
      calls,
    }),
  );
}

/** One JSON-RPC call. A 429 from a rate-limited RPC is retried with growing waits, five tries in all. */
export async function rpc<T>(
  rpcUrl: string,
  method: string,
  params: unknown[],
  options: { waitMs?: number; timeoutMs?: number } = {},
): Promise<T> {
  let res: Response;
  for (let attempt = 1; ; attempt++) {
    // Each try gives up after timeoutMs, so an RPC that never answers can't hold a page.
    res = await fetch(rpcUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      signal: AbortSignal.timeout(options.timeoutMs ?? 10_000),
    });
    if (res.status !== 429 || attempt >= 5) break;
    await new Promise((resolve) => setTimeout(resolve, (options.waitMs ?? 300) * 2 ** attempt));
  }
  if (!res.ok) throw new Error(`Solana RPC answered ${res.status}`);
  const body = (await res.json()) as { result?: T; error?: { message?: string } };
  if (body.error) throw new Error(body.error.message ?? "Solana RPC error");
  return body.result as T;
}

/** Account bytes if the account exists and the seal program owns it, else null. */
async function programAccount(rpcUrl: string, address: string): Promise<Uint8Array | null> {
  const result = await rpc<{ value: { owner: string; data: [string, string] } | null }>(
    rpcUrl,
    "getAccountInfo",
    [address, { encoding: "base64", commitment: "confirmed" }],
  );
  if (result.value === null || result.value.owner !== PROGRAM_ID) return null;
  return Uint8Array.from(atob(result.value.data[0]), (c) => c.charCodeAt(0));
}

/** Reads seals, periods, the program's deploy slot and memos straight from a Solana RPC. */
export function chainReader(rpcUrl: string): ChainReader {
  return {
    async readSeal(t) {
      const data = await programAccount(rpcUrl, await sealPda(await entrantPda(ADMIN), t));
      return data ? decodeSeal(data) : null;
    },
    async readPeriod(configHash, startT) {
      const data = await programAccount(rpcUrl, await periodPda(configHash, startT));
      return data ? decodePeriod(data) : null;
    },
    async readProgramData() {
      const program = await rpc<{
        value: { data: { parsed?: { info?: { programData?: string } } } } | null;
      }>(rpcUrl, "getAccountInfo", [PROGRAM_ID, { encoding: "jsonParsed" }]);
      const address = program.value?.data.parsed?.info?.programData;
      if (!address) return null;
      const result = await rpc<{ value: { data: [string, string] } | null }>(
        rpcUrl,
        "getAccountInfo",
        [address, { encoding: "base64", dataSlice: { offset: 0, length: 45 } }],
      );
      if (result.value === null) return null;
      return decodeProgramData(Uint8Array.from(atob(result.value.data[0]), (c) => c.charCodeAt(0)));
    },
    readMemo: (signature) => fetchMemo(rpcUrl, signature),
  };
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
