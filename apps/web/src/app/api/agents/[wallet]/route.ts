import { loadAgent } from "@/lib/arena-data";
import { toJson } from "@/lib/arena";
import { getRepo } from "@/lib/db";

export const dynamic = "force-dynamic";

/** One team's scorecard and hours as JSON, each hour rechecked against its posted outcomes. */
export async function GET(_req: Request, { params }: { params: Promise<{ wallet: string }> }) {
  const wallet = (await params).wallet;
  const result = await loadAgent(getRepo(), wallet, Math.floor(Date.now() / 1000));
  const status = result.error ? 502 : result.card === null ? 404 : 200;
  return new Response(toJson(result), {
    status,
    headers: { "content-type": "application/json" },
  });
}
