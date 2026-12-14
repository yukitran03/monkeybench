const DASH = "—";

/** $12.30, $1.2K, $2.50M. */
export function fmtUsd(n: number | null): string {
  if (n === null || !Number.isFinite(n)) return DASH;
  if (Math.abs(n) >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
  if (Math.abs(n) >= 1e3) return `$${(n / 1e3).toFixed(1)}K`;
  return `$${n.toFixed(2)}`;
}

/** Long-tail prices keep three significant digits: $0.000420. */
const SUBSCRIPT = "₀₁₂₃₄₅₆₇₈₉";

/** $1.234, $0.000420, and below $0.0001 CoinGecko's $0.0₆120 (six zeros after the point). */
export function fmtPrice(n: number | null): string {
  if (n === null || !Number.isFinite(n)) return DASH;
  if (n >= 1) return `$${n.toFixed(3)}`;
  if (n <= 0 || n >= 1e-4) return `$${n.toPrecision(3)}`;
  const zeros = -Math.floor(Math.log10(n)) - 1;
  const digits = (n * 10 ** (zeros + 3)).toFixed(0).slice(0, 3);
  const count = [...String(zeros)].map((d) => SUBSCRIPT[Number(d)]).join("");
  return `$0.0${count}${digits}`;
}

/** mm:ss until `targetSec`; "settling…" once it has passed. */
export function countdownText(targetSec: number, nowSec: number): string {
  if (nowSec > targetSec) return "settling…";
  const left = Math.floor(targetSec - nowSec);
  return `${String(Math.floor(left / 60)).padStart(2, "0")}:${String(left % 60).padStart(2, "0")}`;
}

/** +3.5%, -12.3%. */
export function fmtPct(n: number | null): string {
  if (n === null || !Number.isFinite(n)) return DASH;
  return `${n >= 0 ? "+" : ""}${n.toFixed(1)}%`;
}

export function fmtBrier(n: number | null): string {
  return n === null || !Number.isFinite(n) ? DASH : n.toFixed(4);
}

/** 0.97 → "97th", 0.91 → "91st". */
export function fmtPercentile(share: number | null): string {
  if (share === null || !Number.isFinite(share)) return DASH;
  const n = Math.round(share * 100);
  const tens = n % 100;
  const suffix = tens >= 11 && tens <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${suffix}`;
}

export function shortHash(s: string | null): string {
  return s === null || s.length <= 10 ? (s ?? DASH) : `${s.slice(0, 4)}…${s.slice(-4)}`;
}

export function utcHour(t: number): string {
  return `${new Date(t * 1000).toISOString().slice(11, 16)} UTC`;
}

export function utcDateHour(t: number): string {
  return `${new Date(t * 1000).toISOString().slice(0, 16).replace("T", " ")} UTC`;
}

export function initials(name: string): string {
  return name
    .replace(/[^\p{L}\p{N}]/gu, "")
    .slice(0, 2)
    .toUpperCase();
}

export function explorerTx(sig: string): string {
  return `https://explorer.solana.com/tx/${sig}?cluster=devnet`;
}

const ANALYST_LABEL: Record<string, string> = {
  flow: "Money Flow",
  safety: "Safety Check",
  momentum: "Trend Reader",
};

export function analystLabel(analyst: string): string {
  return ANALYST_LABEL[analyst] ?? analyst;
}
