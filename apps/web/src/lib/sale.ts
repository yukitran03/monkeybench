import { entrantPda } from "@monkeybench/chain";
import type { Repo } from "@monkeybench/db";
import { address } from "@solana/kit";

/** What a buyer gets for $0.01: a team's sealed calls for the hour, with what checks them. */
export interface SaleBody {
  team: string;
  t: number;
  wallet: string;
  /** The team's entrant account: the commitment hashes it, not the wallet. */
  entrant: string;
  /** The round's tokens, in the order of ps. */
  tokens: string[];
  /** Probabilities in basis points. */
  ps: number[];
  saltHex: string;
  /** sha256("mb1:entry:v1" ‖ t ‖ entrant ‖ n ‖ ps ‖ salt), as sealed on chain. */
  commitment: string;
}

export type Sale = { status: 404 | 410 | 425 } | { status: 200; payTo: string; body: SaleBody };

/**
 * The program takes seals for hour t only while its clock is before t. Selling from t + 1′ (a
 * margin for clock drift) means nobody can buy the calls and seal a copy as their own; selling
 * until t + 10′ leaves most of the hour the calls are about.
 */
export const SALE_OPENS_AFTER_T_SEC = 60;
export const SALE_CLOSES_AFTER_T_SEC = 600;

/** The worker stores house teams by variant ("flow+mem"); on chain they are "mb-flow+mem". */
const dbTeam = (team: string) => (team.startsWith("mb-") ? team.slice(3) : team);

/** A team's calls for hour t are on sale from t + 1′ to t + 10′, if its seal landed. */
export async function saleFor(repo: Repo, team: string, t: number, nowSec: number): Promise<Sale> {
  const entry = (await repo.arenaEntriesFor(t)).find((e) => e.team === dbTeam(team));
  const round = await repo.getArenaRound(t);
  if (entry === undefined || entry.sealSig === null || round === undefined) return { status: 404 };
  if (nowSec < t + SALE_OPENS_AFTER_T_SEC) return { status: 425 };
  if (nowSec >= t + SALE_CLOSES_AFTER_T_SEC) return { status: 410 };
  return {
    status: 200,
    payTo: entry.authority,
    body: {
      team,
      t,
      wallet: entry.authority,
      entrant: await entrantPda(address(entry.authority)),
      tokens: (round.tokens as { token: string }[]).map((x) => x.token),
      ps: entry.ps as number[],
      saltHex: entry.saltHex,
      commitment: entry.commitment,
    },
  };
}

/** The team and hour of a sale request, from its path. */
export function saleFromPath(path: string): { team: string; t: number } | null {
  const m = /\/api\/x402\/calls\/([^/]+)\/(\d+)$/.exec(path);
  return m ? { team: decodeURIComponent(m[1]!), t: Number(m[2]) } : null;
}

/** The request's URL as the buyer sent it: behind the host's proxy the server sees its own. */
export function publicUrl(url: string, headers: Headers): string {
  const host = headers.get("x-forwarded-host");
  if (host === null) return url;
  const u = new URL(url);
  return `${headers.get("x-forwarded-proto") ?? "https"}://${host}${u.pathname}${u.search}`;
}
