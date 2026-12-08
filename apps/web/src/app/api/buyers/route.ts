import { NextResponse } from "next/server";
import { toJson } from "@/lib/arena";
import { loadBuyers } from "@/lib/buyers";
import { getRepo } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Both buyers' summaries and their latest decisions, as JSON. */
export async function GET() {
  const view = await loadBuyers(getRepo());
  return new NextResponse(toJson(view), { headers: { "content-type": "application/json" } });
}
