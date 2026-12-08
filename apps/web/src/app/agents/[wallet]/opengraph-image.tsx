import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { ShareImage } from "@/components/share-image";
import { loadAgent } from "@/lib/arena-data";
import { getRepo } from "@/lib/db";
import { shareCard } from "@/lib/share";

export const alt = "A Monkeybench scorecard: monkeys beaten, read from Solana";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const WALLET = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

/** A team's share card, so a shared link to its page carries its record. */
export default async function AgentImage({ params }: { params: Promise<{ wallet: string }> }) {
  const wallet = (await params).wallet;
  const mark = await readFile(join(process.cwd(), "public/brand/mark.svg"), "utf8");
  const src = `data:image/svg+xml;base64,${Buffer.from(mark).toString("base64")}`;
  const found = WALLET.test(wallet)
    ? await loadAgent(getRepo(), wallet, Math.floor(Date.now() / 1000)).catch(() => null)
    : null;
  const row = found?.card?.row;
  const card = row && found?.period ? shareCard(row, found.period.official) : null;
  return new ImageResponse(ShareImage({ card, kind: row?.verdict.kind ?? "early", src }), size);
}
