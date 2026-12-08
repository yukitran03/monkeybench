import { X402_DEVNET } from "@monkeybench/chain";
import { HTTPFacilitatorClient, x402ResourceServer } from "@x402/core/server";
import { withX402 } from "@x402/next";
import { ExactSvmScheme } from "@x402/svm/exact/server";
import { NextRequest, NextResponse } from "next/server";
import { getRepo } from "@/lib/db";
import { publicUrl, saleFor, saleFromPath } from "@/lib/sale";

export const dynamic = "force-dynamic";

const FACILITATOR = process.env.X402_FACILITATOR_URL ?? "https://x402.org/facilitator";
const now = () => Math.floor(Date.now() / 1000);

/** The sale as it stands for a request path; the route checks it before asking for payment. */
async function saleAt(path: string) {
  const repo = getRepo();
  const ref = saleFromPath(path);
  if (repo === null || ref === null) return { status: 404 as const };
  return saleFor(repo, ref.team, ref.t, now());
}

const server = new x402ResourceServer(new HTTPFacilitatorClient({ url: FACILITATOR })).register(
  X402_DEVNET,
  new ExactSvmScheme(),
);

// One payment config for every team and hour (unkeyed, so it can never fail to match): the
// money goes to the wallet of the team in the path. withX402 settles only after a response
// below 400, so a sale that closes between the 402 and the paid request charges nothing.
const paid = withX402(
  async (req: NextRequest): Promise<NextResponse<unknown>> => {
    const sale = await saleAt(req.nextUrl.pathname);
    if (sale.status !== 200)
      return NextResponse.json({ error: "not on sale" }, { status: sale.status });
    return NextResponse.json(sale.body);
  },
  {
    accepts: {
      scheme: "exact",
      price: "$0.01",
      network: X402_DEVNET,
      payTo: async (ctx) => {
        const sale = await saleAt(ctx.path);
        if (sale.status !== 200) throw new Error("not on sale");
        return sale.payTo;
      },
    },
    description: "A Monkeybench team's sealed calls for the hour that has just started",
    mimeType: "application/json",
  },
  server,
);

/** GET a team's sealed calls for hour t, from t+1′ to t+10′: $0.01 devnet USDC over x402, paid to the team. */
export async function GET(req: NextRequest) {
  const sale = await saleAt(req.nextUrl.pathname);
  if (sale.status === 404) return NextResponse.json({ error: "no sealed calls" }, { status: 404 });
  if (sale.status === 425)
    return NextResponse.json({ error: "on sale from one minute into the hour" }, { status: 425 });
  if (sale.status === 410)
    return NextResponse.json({ error: "sale closed ten minutes into the hour" }, { status: 410 });
  // Named by its public address in the 402, not the container's own.
  return paid(
    new NextRequest(publicUrl(req.url, req.headers), { headers: req.headers, method: req.method }),
  );
}
